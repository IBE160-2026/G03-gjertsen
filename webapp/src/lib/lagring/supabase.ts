// Supabase (PostgreSQL) som valgfritt lager for datalaget i store.ts.
//
// Slås på med DATA_BACKEND=supabase og SUPABASE_DB_URL (connection string fra
// Supabase → Connect → Session pooler). Uten dem brukes JSON-filene som før.
//
// Slik virker det: resten av appen kaller store.ts synkront. Ved oppstart
// (src/instrumentation.ts) lastes derfor alle tabellene inn i minnet, og
// store.ts leser derfra. Hver endring oppdaterer minnet med en gang og lagres
// deretter i Supabase i bakgrunnen, i samme rekkefølge som endringene skjedde.
// Supabase er dermed det varige lageret, men endringer gjort direkte i
// databasen mens appen kjører, blir først synlige etter omstart. Det holder
// for én server; flere servere mot samme database ville kreve at store.ts
// gjøres asynkron (se arkitekturdokumentet, kap. 8).

import type { Sql } from "postgres";

/** Datafilene i store.ts og tabellen hver av dem lagres i. */
export const TABELLER = {
  "consultants.json": "konsulenter",
  "leaders.json": "ledere",
  "portfolios.json": "portefoljer",
  "projects.json": "prosjekter",
  "timesheets.json": "timeforinger",
  "planblocks.json": "planblokker",
  "messages.json": "meldinger",
  "joinrequests.json": "foresporsler",
} as const;
export type Samling = keyof typeof TABELLER;
type Rad = { id: string };

export function brukerSupabase(): boolean {
  return process.env.DATA_BACKEND?.trim().toLowerCase() === "supabase";
}

/** Tabellene: én rad per objekt, objektet selv i `data`, `nr` holder rekkefølgen. */
export const SKJEMA_SQL = [
  ...Object.values(TABELLER).map(
    (t) => `create table if not exists ${t} (
      id text primary key,
      nr bigint not null,
      data jsonb not null
    )`,
  ),
  `create table if not exists meta (
    id int primary key default 1 check (id = 1),
    data jsonb not null
  )`,
  // Appen kobler til som databaseeier og går utenom RLS. Med RLS på og ingen
  // policyer er tabellene stengt for Supabase sitt offentlige REST-API.
  ...[...Object.values(TABELLER), "meta"].map((t) => `alter table ${t} enable row level security`),
];

export async function kobleTil(url = process.env.SUPABASE_DB_URL): Promise<Sql> {
  if (!url) throw new Error("SUPABASE_DB_URL mangler i .env.local (se .env.example).");
  const { default: postgres } = await import("postgres");
  const lokal = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
  return postgres(url, {
    ssl: lokal ? false : "require",
    // Supabase sin transaction pooler (port 6543) støtter ikke prepared statements.
    prepare: false,
    max: 3,
    onnotice: () => {},
  });
}

// --- Minnekopien, delt via globalThis ---
// instrumentation.ts og rutene bygges som separate moduler av Next.js, så
// tilstanden må ligge på globalThis for at de skal se den samme kopien.

interface Tilstand {
  sql: Sql;
  data: Map<string, unknown>;
  /** Siste lagrede versjon av hver rad (JSON-tekst), for å finne hva som endret seg. */
  lagret: Map<Samling, Map<string, string>>;
  nesteNr: Map<Samling, number>;
  kø: Promise<void>;
  feil?: string;
}

const g = globalThis as typeof globalThis & { __faktureringsSupabase?: Tilstand };

export function erLastet(): boolean {
  return g.__faktureringsSupabase !== undefined;
}

/** Leser alle tabellene inn i minnet. Kalles én gang ved oppstart. */
export async function lastInn(): Promise<void> {
  if (g.__faktureringsSupabase) return;
  const sql = await kobleTil();
  const data = new Map<string, unknown>();
  const lagret = new Map<Samling, Map<string, string>>();
  const nesteNr = new Map<Samling, number>();
  for (const [fil, tabell] of Object.entries(TABELLER) as [Samling, string][]) {
    const rader = await sql<{ id: string; nr: string; data: Rad }[]>`
      select id, nr, data from ${sql(tabell)} order by nr`;
    data.set(fil, rader.map((r) => r.data));
    lagret.set(fil, new Map(rader.map((r) => [r.id, JSON.stringify(r.data)])));
    nesteNr.set(fil, rader.reduce((m, r) => Math.max(m, Number(r.nr)), 0) + 1);
  }
  const [meta] = await sql<{ data: unknown }[]>`select data from meta where id = 1`;
  if (!meta) {
    await sql.end();
    throw new Error("Supabase-databasen er tom. Kjør `npm run db:seed` først.");
  }
  data.set("meta.json", meta.data);
  g.__faktureringsSupabase = { sql, data, lagret, nesteNr, kø: Promise.resolve() };
}

function tilstand(): Tilstand {
  const t = g.__faktureringsSupabase;
  if (!t) {
    throw new Error(
      "DATA_BACKEND=supabase, men dataene er ikke lastet fra Supabase. Sjekk serverloggen ved oppstart.",
    );
  }
  return t;
}

export function les(fil: string): unknown {
  const verdi = tilstand().data.get(fil);
  if (verdi === undefined) throw new Error(`Ukjent datafil: ${fil}`);
  return verdi;
}

/**
 * Tar vare på den nye versjonen av en samling: minnet oppdateres straks, og
 * radene som er nye, endret eller borte lagres i Supabase i bakgrunnen.
 */
export function skriv(fil: string, alle: unknown): void {
  const t = tilstand();
  t.data.set(fil, alle);
  if (fil === "meta.json") {
    const json = JSON.stringify(alle);
    køLagring(t, (sql) => sql`update meta set data = ${sql.json(JSON.parse(json))} where id = 1`.then(() => {}));
    return;
  }
  const samling = fil as Samling;
  const tabell = TABELLER[samling];
  const forrige = t.lagret.get(samling)!;
  const nå = new Map<string, string>();
  const endrede: { id: string; nr: number; data: string }[] = [];
  for (const rad of alle as Rad[]) {
    const json = JSON.stringify(rad);
    nå.set(rad.id, json);
    if (forrige.get(rad.id) !== json) {
      const nr = forrige.has(rad.id) ? -1 : t.nesteNr.get(samling)!;
      if (nr !== -1) t.nesteNr.set(samling, nr + 1);
      endrede.push({ id: rad.id, nr, data: json });
    }
  }
  const slettede = [...forrige.keys()].filter((id) => !nå.has(id));
  t.lagret.set(samling, nå);
  if (endrede.length === 0 && slettede.length === 0) return;

  køLagring(t, (sql) =>
    sql.begin(async (tx) => {
      if (slettede.length) await tx`delete from ${tx(tabell)} where id = any(${slettede})`;
      for (const rad of endrede) {
        // nr = -1: raden finnes og beholder plassen sin; bare data oppdateres.
        if (rad.nr === -1) {
          await tx`update ${tx(tabell)} set data = ${tx.json(JSON.parse(rad.data))} where id = ${rad.id}`;
        } else {
          await tx`insert into ${tx(tabell)} (id, nr, data) values (${rad.id}, ${rad.nr}, ${tx.json(JSON.parse(rad.data))})
                   on conflict (id) do update set data = excluded.data`;
        }
      }
    }).then(() => {}),
  );
}

function køLagring(t: Tilstand, jobb: (sql: Sql) => Promise<void>): void {
  t.kø = t.kø
    .then(() => jobb(t.sql))
    .then(() => {
      t.feil = undefined;
    })
    .catch((e: unknown) => {
      t.feil = e instanceof Error ? e.message : String(e);
      console.error(`[supabase] Klarte ikke å lagre endringen: ${t.feil}`);
    });
}

/** Venter til alle endringer er lagret i Supabase (brukes av tester og skript). */
export async function ventPåLagring(): Promise<string | undefined> {
  const t = tilstand();
  await t.kø;
  return t.feil;
}

/** Lukker tilkoblingen og glemmer minnekopien (brukes av tester). */
export async function lukk(): Promise<void> {
  const t = g.__faktureringsSupabase;
  if (!t) return;
  await t.kø;
  await t.sql.end();
  g.__faktureringsSupabase = undefined;
}
