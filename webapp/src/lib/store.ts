// Datalag: leser simulert seed-data og speiler den til en "runtime"-kopi som
// appen faktisk leser og skriver til. Seed-dataen (data/seed/) er
// versjonskontrollert og uendret av appen; runtime-kopien (data/runtime/)
// er gitignorert, slik at nye timeføringer/planer fra en demo-sesjon ikke
// gjør git-treet skittent og en fersk klone alltid starter fra samme
// utgangspunkt. Se brief.md, Scope -> "hvor testdata og hemmeligheter skal ligge".
//
// Standard er en enkel fil-basert "database" for et kurs-forsøk. Resten av
// appen er bare avhengig av funksjonene under, ikke av filformatet, så med
// DATA_BACKEND=supabase lagres de samme dataene i Supabase (PostgreSQL) i
// stedet — se lagring/supabase.ts.

import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { erGyldigISODato, tilISODato } from "./calendar";
import * as supabase from "./lagring/supabase";
import type {
  BliMedForespørsel,
  Consultant,
  Leader,
  Melding,
  PlanBlokk,
  Portfolio,
  Project,
  TimeEntry,
} from "./types";

// Katalogene leses ved hvert kall (ikke ved import), slik at testene kan peke
// datalaget mot en midlertidig katalog med DATA_SEED_DIR / DATA_RUNTIME_DIR.
function seedDir(): string {
  return process.env.DATA_SEED_DIR ?? join(process.cwd(), "data", "seed");
}
function runtimeDir(): string {
  return process.env.DATA_RUNTIME_DIR ?? join(process.cwd(), "data", "runtime");
}

const FILER = [
  "consultants.json",
  "leaders.json",
  "portfolios.json",
  "projects.json",
  "timesheets.json",
  "planblocks.json",
  "messages.json",
  "joinrequests.json",
  "meta.json",
] as const;
type Fil = (typeof FILER)[number];

function skjemaVersjon(katalog: string): number {
  try {
    return Number(JSON.parse(readFileSync(join(katalog, "meta.json"), "utf-8")).skjemaVersjon ?? 1);
  } catch {
    return 0;
  }
}

/**
 * En runtime-kopi i et eldre filformat (lavere skjemaVersjon enn seed-dataen)
 * flyttes til data/runtime-backup-<tid> og erstattes av en fersk kopi, slik
 * at en gammel lokal demo-tilstand aldri får appen til å krasje.
 */
function erstattUtdatertRuntime(): void {
  const rt = runtimeDir();
  if (!existsSync(join(rt, "meta.json"))) return;
  const seedVersjon = skjemaVersjon(seedDir());
  if (seedVersjon > 0 && skjemaVersjon(rt) < seedVersjon) {
    renameSync(rt, `${rt}-backup-${Date.now()}`);
    cache.clear();
  }
}

let runtimeSjekket = "";
function sikreRuntimeInitialisert(): void {
  if (runtimeSjekket !== runtimeDir()) {
    erstattUtdatertRuntime();
    runtimeSjekket = runtimeDir();
  }
  mkdirSync(runtimeDir(), { recursive: true });
  for (const fil of FILER) {
    const mål = join(runtimeDir(), fil);
    if (!existsSync(mål)) {
      const kilde = join(seedDir(), fil);
      if (existsSync(kilde)) {
        copyFileSync(kilde, mål);
      } else {
        writeFileSync(mål, "[]");
      }
    }
  }
}

// timesheets.json er ~1,6 MB; teamoversikten leser den for 30 konsulenter per
// side. Parset innhold caches derfor per fil og gjenbrukes til fila endres
// (mtime). Kallere som endrer data må alltid skrive tilbake med skrivJSON.
const cache = new Map<string, { mtimeMs: number; data: unknown }>();

function lesJSON<T>(fil: Fil): T {
  if (supabase.brukerSupabase()) return supabase.les(fil) as T;
  sikreRuntimeInitialisert();
  const sti = join(runtimeDir(), fil);
  const { mtimeMs } = statSync(sti);
  const treff = cache.get(sti);
  if (treff && treff.mtimeMs === mtimeMs) return treff.data as T;
  const data = JSON.parse(readFileSync(sti, "utf-8")) as T;
  cache.set(sti, { mtimeMs, data });
  return data;
}

function skrivJSON<T>(fil: Fil, data: T): void {
  if (supabase.brukerSupabase()) return supabase.skriv(fil, data);
  sikreRuntimeInitialisert();
  const sti = join(runtimeDir(), fil);
  writeFileSync(sti, JSON.stringify(data, null, 2));
  cache.set(sti, { mtimeMs: statSync(sti).mtimeMs, data });
}

/** Neste ledige id på formen <prefiks><tall>, f.eks. e11491 eller pb12. */
function nesteId(prefiks: string, eksisterende: { id: string }[]): string {
  let maks = 0;
  for (const { id } of eksisterende) {
    if (id.startsWith(prefiks)) maks = Math.max(maks, Number(id.slice(prefiks.length)) || 0);
  }
  return `${prefiks}${maks + 1}`;
}

// --- Meta / "i dag" ---

export interface Meta {
  asOfDate: string;
  skjemaVersjon?: number;
  generertMed?: string;
}

export function hentMeta(): Meta {
  return lesJSON<Meta>("meta.json");
}

/**
 * "I dag" for alle beregninger. Standard er seed-dataens asOfDate (29.10.2026),
 * slik at demoen er reproduserbar. Miljøvariabelen AS_OF_DATE overstyrer:
 * "idag" gir dagens dato (nødvendig når ekte timer hentes fra Clockify),
 * en ISO-dato (YYYY-MM-DD) gir den datoen. Timer etter denne datoen lagres,
 * men teller ikke i faktureringsgraden før datoen er nådd.
 */
export function hentAsOfDate(): string {
  const overstyring = process.env.AS_OF_DATE?.trim().toLowerCase();
  if (overstyring === "idag" || overstyring === "today") return tilISODato(new Date());
  if (overstyring && erGyldigISODato(overstyring)) return overstyring;
  return hentMeta().asOfDate;
}

// --- Personer og porteføljer ---

export function hentKonsulenter(): Consultant[] {
  return lesJSON<Consultant[]>("consultants.json");
}

export function hentKonsulent(id: string): Consultant | undefined {
  return hentKonsulenter().find((k) => k.id === id);
}

export function hentLedere(): Leader[] {
  return lesJSON<Leader[]>("leaders.json");
}

export function hentLeder(id: string): Leader | undefined {
  return hentLedere().find((l) => l.id === id);
}

export function hentPorteføljer(): Portfolio[] {
  return lesJSON<Portfolio[]>("portfolios.json");
}

// --- Prosjekter ---

export function hentProsjekter(): Project[] {
  return lesJSON<Project[]>("projects.json");
}

export function hentProsjektMap(): Map<string, Project> {
  return new Map(hentProsjekter().map((p) => [p.id, p]));
}

/** Legger til prosjektet hvis det ikke finnes fra før (matcher på id). */
export function sikreProsjekt(prosjekt: Project): Project {
  const alle = hentProsjekter();
  const finnes = alle.find((p) => p.id === prosjekt.id);
  if (finnes) return finnes;
  alle.push(prosjekt);
  skrivJSON("projects.json", alle);
  return prosjekt;
}

/** Oppretter et nytt prosjekt med neste ledige id (p9, p10, …). */
export function leggTilProsjekt(prosjekt: Omit<Project, "id">): Project {
  const alle = hentProsjekter();
  const nytt: Project = { ...prosjekt, id: nesteId("p", alle) };
  alle.push(nytt);
  skrivJSON("projects.json", alle);
  return nytt;
}

/** Setter eller fjerner "ledig"-merket på et prosjekt (PRD FR-16). */
export function settProsjektÅpent(prosjektId: string, åpen: Project["åpen"] | null): Project | undefined {
  const alle = hentProsjekter();
  const prosjekt = alle.find((p) => p.id === prosjektId);
  if (!prosjekt) return undefined;
  if (åpen) prosjekt.åpen = åpen;
  else delete prosjekt.åpen;
  skrivJSON("projects.json", alle);
  return prosjekt;
}

// --- Timeføringer ---

/**
 * Førte timer fram til og med «i dag» (hentAsOfDate). Seed-dataen dekker hele
 * året, så føringer etter «i dag» finnes i fila, men er ikke ført ennå sett
 * fra appen — de skjules her og dukker opp når datoen er nådd.
 */
export function hentTimeføringer(konsulentId?: string): TimeEntry[] {
  const idag = hentAsOfDate();
  return lesJSON<TimeEntry[]>("timesheets.json").filter(
    (e) => e.dato <= idag && (!konsulentId || e.konsulentId === konsulentId),
  );
}

export function leggTilTimeføring(entry: Omit<TimeEntry, "id">): TimeEntry {
  const alle = lesJSON<TimeEntry[]>("timesheets.json");
  const ny: TimeEntry = { ...entry, id: nesteId("e", alle) };
  alle.push(ny);
  skrivJSON("timesheets.json", alle);
  return ny;
}

/** Oppdaterer felter på en av konsulentens føringer. */
export function oppdaterTimeføring(
  konsulentId: string,
  entryId: string,
  endring: Partial<Omit<TimeEntry, "id" | "konsulentId">>,
): TimeEntry | undefined {
  const alle = lesJSON<TimeEntry[]>("timesheets.json");
  const entry = alle.find((e) => e.id === entryId && e.konsulentId === konsulentId);
  if (!entry) return undefined;
  Object.assign(entry, endring);
  for (const [nøkkel, verdi] of Object.entries(endring)) {
    if (verdi === undefined) delete (entry as unknown as Record<string, unknown>)[nøkkel];
  }
  skrivJSON("timesheets.json", alle);
  return entry;
}

/** Sletter én timeføring for en konsulent. Returnerer false hvis den ikke fantes. */
export function slettTimeføring(konsulentId: string, entryId: string): boolean {
  const alle = lesJSON<TimeEntry[]>("timesheets.json");
  const gjenstår = alle.filter((e) => !(e.id === entryId && e.konsulentId === konsulentId));
  if (gjenstår.length === alle.length) return false;
  skrivJSON("timesheets.json", gjenstår);
  return true;
}

export interface SynkResultat {
  nye: number;
  oppdaterte: number;
  slettede: number;
}

/**
 * Speiler timeføringer fra en ekstern kilde (f.eks. Clockify) inn for én
 * konsulent i perioden [fra, til] (begge inklusive). Føringer matches på
 * (kilde, eksternId), så gjentatte synkroniseringer gir ingen duplikater, og
 * føringer som er slettet i kilden innenfor perioden fjernes også her.
 * Manuelt førte timer røres aldri — og føringer appen selv har skrevet til
 * kilden (manuelle føringer med eksternId, PRD FR-23) hoppes over, slik at de
 * ikke kommer tilbake som duplikater.
 */
export function synkroniserEksterneTimeføringer(
  konsulentId: string,
  kilde: NonNullable<TimeEntry["kilde"]>,
  fra: string,
  til: string,
  eksterne: Omit<TimeEntry, "id" | "konsulentId" | "kilde">[],
): SynkResultat {
  const alle = lesJSON<TimeEntry[]>("timesheets.json");
  const erFraKilden = (e: TimeEntry) =>
    e.konsulentId === konsulentId && e.kilde === kilde && e.dato >= fra && e.dato <= til;
  const skrevetAvAppen = new Set(
    alle
      .filter((e) => e.konsulentId === konsulentId && !e.kilde && e.eksternId)
      .map((e) => e.eksternId),
  );
  const innkommende = eksterne.filter((e) => !skrevetAvAppen.has(e.eksternId));

  const eksisterende = new Map(alle.filter(erFraKilden).map((e) => [e.eksternId, e]));
  const innkommendeIder = new Set(innkommende.map((e) => e.eksternId));
  let nesteNr = Number(nesteId("e", alle).slice(1));

  const resultat: SynkResultat = { nye: 0, oppdaterte: 0, slettede: 0 };
  const beholdt = alle.filter((e) => {
    if (erFraKilden(e) && !innkommendeIder.has(e.eksternId)) {
      resultat.slettede++;
      return false;
    }
    return true;
  });

  for (const ekstern of innkommende) {
    const gammel = eksisterende.get(ekstern.eksternId);
    if (gammel) {
      const endret =
        gammel.dato !== ekstern.dato ||
        gammel.timer !== ekstern.timer ||
        gammel.type !== ekstern.type ||
        gammel.prosjektId !== ekstern.prosjektId;
      if (endret) {
        Object.assign(gammel, ekstern);
        resultat.oppdaterte++;
      }
    } else {
      beholdt.push({ ...ekstern, id: `e${nesteNr++}`, konsulentId, kilde });
      resultat.nye++;
    }
  }

  skrivJSON("timesheets.json", beholdt);
  return resultat;
}

// --- Planblokker (PRD FR-4) ---

export function hentPlanblokker(konsulentId?: string): PlanBlokk[] {
  const alle = lesJSON<PlanBlokk[]>("planblocks.json");
  return konsulentId ? alle.filter((b) => b.konsulentId === konsulentId) : alle;
}

export function leggTilPlanblokk(blokk: Omit<PlanBlokk, "id">): PlanBlokk {
  const alle = lesJSON<PlanBlokk[]>("planblocks.json");
  const ny: PlanBlokk = { ...blokk, id: nesteId("pb", alle) };
  alle.push(ny);
  skrivJSON("planblocks.json", alle);
  return ny;
}

export function oppdaterPlanblokk(
  konsulentId: string,
  id: string,
  endring: Partial<Pick<PlanBlokk, "omfang" | "dato" | "timer" | "prosjektId">>,
): PlanBlokk | undefined {
  const alle = lesJSON<PlanBlokk[]>("planblocks.json");
  const blokk = alle.find((b) => b.id === id && b.konsulentId === konsulentId);
  if (!blokk) return undefined;
  Object.assign(blokk, endring);
  skrivJSON("planblocks.json", alle);
  return blokk;
}

export function slettPlanblokk(konsulentId: string, id: string): boolean {
  const alle = lesJSON<PlanBlokk[]>("planblocks.json");
  const gjenstår = alle.filter((b) => !(b.id === id && b.konsulentId === konsulentId));
  if (gjenstår.length === alle.length) return false;
  skrivJSON("planblocks.json", gjenstår);
  return true;
}

// --- Meldinger (PRD FR-19) ---

export function hentMeldinger(brukerId: string): Melding[] {
  return lesJSON<Melding[]>("messages.json").filter(
    (m) => m.fraId === brukerId || m.tilId === brukerId,
  );
}

export function leggTilMelding(melding: Omit<Melding, "id">): Melding {
  const alle = lesJSON<Melding[]>("messages.json");
  const ny: Melding = { ...melding, id: nesteId("m", alle) };
  alle.push(ny);
  skrivJSON("messages.json", alle);
  return ny;
}

/** Markerer meldingen som lest — bare mottakeren kan gjøre det. */
export function markerMeldingLest(brukerId: string, meldingId: string): boolean {
  const alle = lesJSON<Melding[]>("messages.json");
  const melding = alle.find((m) => m.id === meldingId && m.tilId === brukerId);
  if (!melding) return false;
  melding.lest = true;
  skrivJSON("messages.json", alle);
  return true;
}

// --- Bli-med-forespørsler (PRD FR-18) ---

export function hentForespørsler(): BliMedForespørsel[] {
  return lesJSON<BliMedForespørsel[]>("joinrequests.json");
}

export function leggTilForespørsel(f: Omit<BliMedForespørsel, "id">): BliMedForespørsel {
  const alle = hentForespørsler();
  const ny: BliMedForespørsel = { ...f, id: nesteId("f", alle) };
  alle.push(ny);
  skrivJSON("joinrequests.json", alle);
  return ny;
}

export function settForespørselStatus(
  id: string,
  status: BliMedForespørsel["status"],
): BliMedForespørsel | undefined {
  const alle = hentForespørsler();
  const f = alle.find((x) => x.id === id);
  if (!f) return undefined;
  f.status = status;
  skrivJSON("joinrequests.json", alle);
  return f;
}
