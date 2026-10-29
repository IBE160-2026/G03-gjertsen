// Genererer simulert/seed-data for 30 konsulenter + 1 leder, formet som
// Tripletex-modellen (timesheets, projects, employees) — se brief.md, Scope.
// Deterministisk (seedet RNG), så output er reproduserbart. Kjør med:
//   npm run seed
// Output skrives til data/seed/*.json (versjonskontrollert, kun fiktive data).

import { writeFileSync, mkdirSync } from "node:fs";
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
  PlannedWork,
} from "../src/lib/types.ts";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, "..", "data", "seed");

// "I dag" for demoen — matcher datoen prosjektet faktisk ble bygget, slik at
// tallene føles aktuelle når sensor kjører appen.
export const AS_OF_DATE = "2026-10-29";
const YEAR = 2026;
const YEAR_START = `${YEAR}-01-01`;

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
  { id: "p1", navn: "Kjernebank-modernisering", kunde: "Nordvest Bank", fakturerbar: true },
  { id: "p2", navn: "Netthandel-plattform", kunde: "Molde Handel AS", fakturerbar: true },
  { id: "p3", navn: "Lagerstyringssystem", kunde: "Romsdal Logistikk", fakturerbar: true },
  { id: "p4", navn: "Pasientportal", kunde: "Helse Nordvest", fakturerbar: true },
  { id: "p5", navn: "Fiskeri-dataplattform", kunde: "Havbruk Vest", fakturerbar: true },
  { id: "p6", navn: "Reiseplanlegger", kunde: "Fjord Reiser", fakturerbar: true },
  { id: "p7", navn: "HR-system", kunde: "Kommune Nord", fakturerbar: true },
  { id: "p8", navn: "Internt verktøy / administrasjon", kunde: "—", fakturerbar: false },
];
const FAKTURERBARE_PROSJEKTER = PROSJEKTER.filter((p) => p.fakturerbar);

// --- Leder ---
const LEDER: Leader = { id: "leder-1", navn: "Line Haugen" };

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
}

const ANTALL_KONSULENTER = 30;
const konsulenter: KonsulentProfil[] = [];

for (let i = 1; i <= ANTALL_KONSULENTER; i++) {
  const id = `k${i}`;
  // De fleste har 80 % mål, noen få har et individuelt justert mål —
  // viser override-muligheten fra brief.md.
  const mål = i % 11 === 0 ? 0.7 : i % 7 === 0 ? 0.85 : 0.8;
  const consultant: Consultant = { id, navn: unikNavn(), mål, lederId: LEDER.id };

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

// --- Deklarert plan for november 2026 (valgknapp-flyten) ---
const plans: PlannedWork[] = konsulenter.map(({ consultant, fakturerbarAndel, hovedprosjekt, biprosjekt }) => {
  // Planen varierer rundt konsulentens historiske andel, med litt støy —
  // slik at noen planlegger nok til å ta igjen etterslep, andre ikke.
  const planAndel = Math.min(0.95, Math.max(0.2, fakturerbarAndel + (rng() - 0.5) * 0.3));
  const timerPerDagHoved = Math.round(STANDARD_ARBEIDSDAG_TIMER * planAndel * 2) / 2;
  const valg = [{ prosjektId: hovedprosjekt.id, timerPerDag: timerPerDagHoved }];
  if (biprosjekt && rng() < 0.4) {
    valg.push({ prosjektId: biprosjekt.id, timerPerDag: 0.5 });
  }
  return { konsulentId: consultant.id, måned: "2026-11", valg };
});

// --- Skriv ut ---
mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(join(OUT_DIR, "projects.json"), JSON.stringify(PROSJEKTER, null, 2));
writeFileSync(join(OUT_DIR, "leaders.json"), JSON.stringify([LEDER], null, 2));
writeFileSync(
  join(OUT_DIR, "consultants.json"),
  JSON.stringify(konsulenter.map((k) => k.consultant), null, 2),
);
writeFileSync(join(OUT_DIR, "timesheets.json"), JSON.stringify(timeEntries, null, 2));
writeFileSync(join(OUT_DIR, "plans.json"), JSON.stringify(plans, null, 2));
writeFileSync(
  join(OUT_DIR, "meta.json"),
  JSON.stringify({ asOfDate: AS_OF_DATE, generertMed: "scripts/generate-seed.mts" }, null, 2),
);

console.log(`Generert ${konsulenter.length} konsulenter, ${timeEntries.length} timeføringer, ${plans.length} planer.`);
console.log(`Skrevet til ${OUT_DIR}`);
