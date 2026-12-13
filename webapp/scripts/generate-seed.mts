// Genererer simulert/seed-data for 30 konsulenter, 2 porteføljeledere og 1 daglig leder, formet som
// Tripletex-modellen (timesheets, projects, employees) — se brief.md, Scope.
// Deterministisk (seedet RNG), så output er reproduserbart. Kjør med:
//   npm run seed
// Output skrives til data/seed/*.json (versjonskontrollert, kun fiktive data).

import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  norskeHelligdager,
  erVirkedag,
  STANDARD_ARBEIDSDAG_TIMER,
} from "../src/lib/calendar.ts";
import type {
  Consultant,
  Leader,
  Project,
  TimeEntry,
  PlanBlokk,
  Portfolio,
  Melding,
} from "../src/lib/types.ts";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, "..", "data", "seed");

// "I dag" for demoen — matcher datoen prosjektet faktisk ble bygget, slik at
// tallene føles aktuelle når sensor kjører appen.
export const AS_OF_DATE = "2026-10-29";
const YEAR = 2026;
const YEAR_START = `${YEAR}-01-01`;
const YEAR_END = `${YEAR}-12-31`;

// --- Seedet RNG (mulberry32) for reproduserbar, men variert, testdata ---
function mulberry32(seed: number) {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry32(160); // "IBE 160"

function velgEn<T>(liste: T[]): T {
  return liste[Math.floor(rng() * liste.length)];
}
function heltall(min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

// --- Navn ---
const FORNAVN = [
  "Emma", "Olivia", "Nora", "Sofie", "Ella", "Maja", "Ingrid", "Sara",
  "Leah", "Thea", "Jakob", "Lucas", "Oskar", "Noah", "William", "Elias",
  "Aksel", "Filip", "Isak", "Henrik", "Mathias", "Kristian", "Sander",
  "Tobias", "Martin", "Andreas", "Marte", "Hedda", "Vilde", "Amalie",
];
const ETTERNAVN = [
  "Hansen", "Johansen", "Olsen", "Larsen", "Andersen", "Pedersen",
  "Nilsen", "Kristiansen", "Jensen", "Karlsen", "Johnsen", "Pettersen",
  "Eriksen", "Berg", "Haugen", "Hagen", "Johannessen", "Andreassen",
  "Jacobsen", "Dahl", "Jørgensen", "Halvorsen", "Lund", "Bakken",
];

// --- Prosjekter (kunder) ---
const PROSJEKTER: Project[] = [
  { id: "p1", navn: "Kjernebank-modernisering", kunde: "Nordvest Bank", fakturerbar: true, portefoljeId: "pf-1" },
  { id: "p2", navn: "Netthandel-plattform", kunde: "Molde Handel AS", fakturerbar: true, portefoljeId: "pf-1" },
  { id: "p3", navn: "Lagerstyringssystem", kunde: "Romsdal Logistikk", fakturerbar: true, portefoljeId: "pf-1" },
  { id: "p4", navn: "Pasientportal", kunde: "Helse Nordvest", fakturerbar: true, portefoljeId: "pf-2" },
  { id: "p5", navn: "Fiskeri-dataplattform", kunde: "Havbruk Vest", fakturerbar: true, portefoljeId: "pf-2" },
  { id: "p6", navn: "Reiseplanlegger", kunde: "Fjord Reiser", fakturerbar: true, portefoljeId: "pf-1" },
  { id: "p7", navn: "HR-system", kunde: "Kommune Nord", fakturerbar: true, portefoljeId: "pf-2" },
  { id: "p8", navn: "Internt verktøy / administrasjon", kunde: "—", fakturerbar: false, portefoljeId: null },
];
const FAKTURERBARE_PROSJEKTER = PROSJEKTER.filter((p) => p.fakturerbar);

// --- Leder ---
// --- Ledere og porteføljer (PRD FR-20: daglig leder -> porteføljeledere -> konsulenter) ---
const LEDERE: Leader[] = [
  { id: "leder-1", navn: "Line Haugen", rolle: "daglig-leder" },
  { id: "leder-2", navn: "Ola Berg", rolle: "porteføljeleder" },
  { id: "leder-3", navn: "Kari Lunde", rolle: "porteføljeleder" },
];
const PORTEFØLJER: Portfolio[] = [
  { id: "pf-1", navn: "Bank og handel", lederId: "leder-2" },
  { id: "pf-2", navn: "Helse og offentlig", lederId: "leder-3" },
];

// --- Dato-hjelpere (lokale, for å unngå å dra med UI-kode hit) ---
function tilISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function alleDatoerIPeriode(fraISO: string, tilISODatoInklusiv: string): Date[] {
  const fra = new Date(fraISO + "T00:00:00");
  const til = new Date(tilISODatoInklusiv + "T00:00:00");
  const datoer: Date[] = [];
  for (let d = new Date(fra); d <= til; d.setDate(d.getDate() + 1)) {
    datoer.push(new Date(d));
  }
  return datoer;
}

const HELLIGDAGER_2026 = norskeHelligdager(YEAR);
const ALLE_DATOER_YTD = alleDatoerIPeriode(YEAR_START, AS_OF_DATE);
const VIRKEDAGER_YTD = ALLE_DATOER_YTD.filter(
  (d) => erVirkedag(d) && !HELLIGDAGER_2026.has(tilISO(d)),
);

// --- Konsulenter ---
const brukteNavn = new Set<string>();
function unikNavn(): string {
  let navn: string;
  do {
    navn = `${velgEn(FORNAVN)} ${velgEn(ETTERNAVN)}`;
  } while (brukteNavn.has(navn));
  brukteNavn.add(navn);
  return navn;
}

interface KonsulentProfil {
  consultant: Consultant;
  /** Andel av en vanlig arbeidsdag som går til fakturerbart arbeid (før støy). */
  fakturerbarAndel: number;
  hovedprosjekt: Project;
  biprosjekt: Project | null;
  feriedager: Set<string>;
  sykedager: Set<string>;
  antallFeriedagerIÅr: number;
}

const ANTALL_KONSULENTER = 30;
const konsulenter: KonsulentProfil[] = [];

for (let i = 1; i <= ANTALL_KONSULENTER; i++) {
  const id = `k${i}`;
  // De fleste har 80 % mål, noen få har et individuelt justert mål —
  // viser override-muligheten fra brief.md.
  const mål = i % 11 === 0 ? 0.7 : i % 7 === 0 ? 0.85 : 0.8;
  const consultant: Consultant = { id, navn: unikNavn(), mål };

  // Spredning i fakturerbar andel gir et realistisk mangfold: noen klart
  // over mål, noen klart under — nyttig for å demonstrere varselregelen.
  const fakturerbarAndel = 0.55 + rng() * 0.42; // ~0.55–0.97

  const hovedprosjekt = velgEn(FAKTURERBARE_PROSJEKTER);
  const biprosjekt =
    rng() < 0.6
      ? velgEn(FAKTURERBARE_PROSJEKTER.filter((p) => p.id !== hovedprosjekt.id))
      : null;

  // Ferie: 18–24 virkedager spredt gjennom året (forholdsmessig framskrevet
  // til "i dag"), sykdom: 2–6 dager.
  const antallFeriedagerIÅr = heltall(18, 24);
  const andelÅretGått = ALLE_DATOER_YTD.length / 365;
  const antallFeriedagerHittil = Math.round(antallFeriedagerIÅr * andelÅretGått);
  const antallSykedagerHittil = heltall(1, 4);

  const virkedagerKopi = [...VIRKEDAGER_YTD];
  const feriedager = new Set<string>();
  for (let k = 0; k < antallFeriedagerHittil && virkedagerKopi.length > 0; k++) {
    const idx = heltall(0, virkedagerKopi.length - 1);
    feriedager.add(tilISO(virkedagerKopi[idx]));
    virkedagerKopi.splice(idx, 1);
  }
  const sykedager = new Set<string>();
  for (let k = 0; k < antallSykedagerHittil && virkedagerKopi.length > 0; k++) {
    const idx = heltall(0, virkedagerKopi.length - 1);
    sykedager.add(tilISO(virkedagerKopi[idx]));
    virkedagerKopi.splice(idx, 1);
  }

  konsulenter.push({
    consultant,
    fakturerbarAndel,
    hovedprosjekt,
    biprosjekt,
    feriedager,
    sykedager,
    antallFeriedagerIÅr,
  });
}

// --- Timeføringer (TimeEntry) for hele YTD-perioden ---
let entryId = 1;
const timeEntries: TimeEntry[] = [];

for (const profil of konsulenter) {
  for (const dato of VIRKEDAGER_YTD) {
    const iso = tilISO(dato);
    const { consultant, fakturerbarAndel, hovedprosjekt, biprosjekt, feriedager, sykedager } =
      profil;

    if (feriedager.has(iso)) {
      timeEntries.push({
        id: `e${entryId++}`,
        konsulentId: consultant.id,
        dato: iso,
        prosjektId: null,
        timer: STANDARD_ARBEIDSDAG_TIMER,
        type: "ferie",
      });
      continue;
    }
    if (sykedager.has(iso)) {
      timeEntries.push({
        id: `e${entryId++}`,
        konsulentId: consultant.id,
        dato: iso,
        prosjektId: null,
        timer: STANDARD_ARBEIDSDAG_TIMER,
        type: "sykdom",
      });
      continue;
    }

    // Litt daglig støy rundt konsulentens typiske fakturerbare andel.
    const støy = (rng() - 0.5) * 0.2;
    const andelIDag = Math.min(1, Math.max(0, fakturerbarAndel + støy));
    const fakturerbareTimer = Math.round(STANDARD_ARBEIDSDAG_TIMER * andelIDag * 2) / 2;
    const internTimer = Math.round((STANDARD_ARBEIDSDAG_TIMER - fakturerbareTimer) * 2) / 2;

    if (fakturerbareTimer > 0) {
      const brukBiprosjekt = biprosjekt && rng() < 0.3;
      timeEntries.push({
        id: `e${entryId++}`,
        konsulentId: consultant.id,
        dato: iso,
        prosjektId: brukBiprosjekt ? biprosjekt!.id : hovedprosjekt.id,
        timer: fakturerbareTimer,
        type: "fakturerbar",
      });
    }
    if (internTimer > 0) {
      timeEntries.push({
        id: `e${entryId++}`,
        konsulentId: consultant.id,
        dato: iso,
        prosjektId: null,
        timer: internTimer,
        type: "internt",
      });
    }
  }
}

// --- Timeføringer for resten av året (etter AS_OF_DATE t.o.m. 31.12) ---
// Seed-dataen dekker hele 2026, slik at AS_OF_DATE=idag (eller en senere fast
// dato) har komplette timer fram til «i dag». Føringer etter gjeldende «i dag»
// skjules av datalaget (store.ts: hentTimeføringer). Egen RNG, så alt fram til
// AS_OF_DATE — og dermed demoen og testene — er identisk med før.
const rngResten = mulberry32(2026);
const VIRKEDAGER_RESTEN = alleDatoerIPeriode(leggTilEnDag(AS_OF_DATE), YEAR_END).filter(
  (d) => erVirkedag(d) && !HELLIGDAGER_2026.has(tilISO(d)),
);
function leggTilEnDag(iso: string): string {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + 1);
  return tilISO(d);
}
for (const profil of konsulenter) {
  const { consultant, fakturerbarAndel, hovedprosjekt, biprosjekt } = profil;
  // Resten av årets ferie: de fleste tar ut det som gjenstår i romjula og
  // et par dager i november/desember; i tillegg 0–2 sykedager.
  const gjenståendeFerie = Math.max(0, profil.antallFeriedagerIÅr - profil.feriedager.size);
  const romjul = VIRKEDAGER_RESTEN.filter((d) => tilISO(d) >= `${YEAR}-12-21`);
  const tidligere = VIRKEDAGER_RESTEN.filter((d) => tilISO(d) < `${YEAR}-12-21`);
  const ferie = new Set<string>();
  for (const d of romjul.slice(0, gjenståendeFerie)) ferie.add(tilISO(d));
  for (let k = ferie.size; k < gjenståendeFerie && tidligere.length > 0; k++) {
    ferie.add(tilISO(tidligere.splice(Math.floor(rngResten() * tidligere.length), 1)[0]));
  }
  const syk = new Set<string>();
  const antallSyk = Math.floor(rngResten() * 3);
  for (let k = 0; k < antallSyk && tidligere.length > 0; k++) {
    syk.add(tilISO(tidligere.splice(Math.floor(rngResten() * tidligere.length), 1)[0]));
  }

  for (const dato of VIRKEDAGER_RESTEN) {
    const iso = tilISO(dato);
    const fravær = ferie.has(iso) ? "ferie" : syk.has(iso) ? "sykdom" : null;
    if (fravær) {
      timeEntries.push({ id: `e${entryId++}`, konsulentId: consultant.id, dato: iso, prosjektId: null, timer: STANDARD_ARBEIDSDAG_TIMER, type: fravær });
      continue;
    }
    const andelIDag = Math.min(1, Math.max(0, fakturerbarAndel + (rngResten() - 0.5) * 0.2));
    const fakturerbareTimer = Math.round(STANDARD_ARBEIDSDAG_TIMER * andelIDag * 2) / 2;
    const internTimer = Math.round((STANDARD_ARBEIDSDAG_TIMER - fakturerbareTimer) * 2) / 2;
    if (fakturerbareTimer > 0) {
      const brukBiprosjekt = biprosjekt && rngResten() < 0.3;
      timeEntries.push({ id: `e${entryId++}`, konsulentId: consultant.id, dato: iso, prosjektId: brukBiprosjekt ? biprosjekt!.id : hovedprosjekt.id, timer: fakturerbareTimer, type: "fakturerbar" });
    }
    if (internTimer > 0) {
      timeEntries.push({ id: `e${entryId++}`, konsulentId: consultant.id, dato: iso, prosjektId: null, timer: internTimer, type: "internt" });
    }
  }
}

// --- Planblokker (PRD FR-4) fra i dag og ut desember ---
// Ukeblokker: hovedprosjektet med konsulentens planlagte andel, resten
// internt. Ulik planleggingshorisont gir et realistisk bilde: de fleste har
// planlagt november, noen også starten av desember, og noen har tomme uker
// (rødt i planleggeren og kapasitetsrutenettet).
const INTERNT_PROSJEKT = PROSJEKTER.find((p) => !p.fakturerbar)!;
function arbeidstimerIUke(mandag: Date, fraISO: string): number {
  let timer = 0;
  for (let i = 0; i < 5; i++) {
    const d = new Date(mandag);
    d.setDate(d.getDate() + i);
    const iso = tilISO(d);
    if (iso >= fraISO && !HELLIGDAGER_2026.has(iso)) timer += STANDARD_ARBEIDSDAG_TIMER;
  }
  return timer;
}
const asOf = new Date(AS_OF_DATE + "T00:00:00");
const førsteMandag = new Date(asOf);
førsteMandag.setDate(asOf.getDate() - ((asOf.getDay() + 6) % 7));
const SISTE_PLANLAGTE_MANDAG = { kort: "2026-11-09", normal: "2026-11-23", lang: "2026-12-07" } as const;

let blokkId = 1;
const planblokker: PlanBlokk[] = [];
for (const { consultant, fakturerbarAndel, hovedprosjekt } of konsulenter) {
  const planAndel = Math.min(0.95, Math.max(0.2, fakturerbarAndel + (rng() - 0.5) * 0.3));
  const r = rng();
  const horisont = r < 0.25 ? "kort" : r < 0.7 ? "normal" : "lang";
  for (let m = new Date(førsteMandag); tilISO(m) <= SISTE_PLANLAGTE_MANDAG[horisont]; m.setDate(m.getDate() + 7)) {
    const tilgjengelig = arbeidstimerIUke(m, AS_OF_DATE);
    if (tilgjengelig === 0) continue;
    const hoved = Math.min(tilgjengelig, Math.round(tilgjengelig * planAndel * 2) / 2);
    const mandag = tilISO(m);
    planblokker.push({ id: `pb${blokkId++}`, konsulentId: consultant.id, prosjektId: hovedprosjekt.id, omfang: "uke", dato: mandag, timer: hoved });
    if (tilgjengelig - hoved > 0) {
      planblokker.push({ id: `pb${blokkId++}`, konsulentId: consultant.id, prosjektId: INTERNT_PROSJEKT.id, omfang: "uke", dato: mandag, timer: tilgjengelig - hoved });
    }
  }
}

// --- Ledige prosjekter (PRD FR-16) og et par meldinger (FR-19) ---
const ÅPNE: Record<string, NonNullable<Project["åpen"]>> = {
  p3: { timerPerUke: 15, notat: "Trenger en backend-utvikler til integrasjonen mot lagerrobotene.", åpnet: "2026-10-26" },
  p4: { timerPerUke: 22.5, notat: "Ny modul for timebestilling — oppstart i november.", åpnet: "2026-10-27" },
};
for (const p of PROSJEKTER) if (ÅPNE[p.id]) p.åpen = ÅPNE[p.id];

const iBank = konsulenter.find((k) => k.hovedprosjekt.portefoljeId === "pf-1")!.consultant;
const meldinger: Melding[] = [
  { id: "m1", fraId: "leder-1", tilId: "k1", tekst: "Hei! Fint å se at du har planlagt november. Si fra hvis du trenger mer å gjøre i desember.", sendt: "2026-10-27T09:12:00", lest: true },
  { id: "m2", fraId: "leder-2", tilId: iBank.id, tekst: "Lagerstyringssystem trenger folk fra uke 46 — er det noe for deg?", sendt: "2026-10-28T14:03:00", lest: false },
];

// --- Skriv ut ---
// Øk SKJEMA_VERSJON når filformatet endres: appen erstatter da en gammel
// runtime-kopi automatisk (se store.ts).
const SKJEMA_VERSJON = 3; // 3: timeføringer for hele året
mkdirSync(OUT_DIR, { recursive: true });
rmSync(join(OUT_DIR, "plans.json"), { force: true });
const skriv = (fil: string, data: unknown) => writeFileSync(join(OUT_DIR, fil), JSON.stringify(data, null, 2));
skriv("projects.json", PROSJEKTER);
skriv("leaders.json", LEDERE);
skriv("portfolios.json", PORTEFØLJER);
skriv("consultants.json", konsulenter.map((k) => k.consultant));
skriv("timesheets.json", timeEntries);
skriv("planblocks.json", planblokker);
skriv("messages.json", meldinger);
skriv("joinrequests.json", []);
skriv("meta.json", { asOfDate: AS_OF_DATE, skjemaVersjon: SKJEMA_VERSJON, generertMed: "scripts/generate-seed.mts" });

console.log(`Generert ${konsulenter.length} konsulenter, ${timeEntries.length} timeføringer, ${planblokker.length} planblokker.`);
console.log(`Skrevet til ${OUT_DIR}`);
