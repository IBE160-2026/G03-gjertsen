// Datalag: leser simulert seed-data og speiler den til en "runtime"-kopi som
// appen faktisk leser og skriver til. Seed-dataen (data/seed/) er
// versjonskontrollert og uendret av appen; runtime-kopien (data/runtime/)
// er gitignorert, slik at nye timeføringer/planer fra en demo-sesjon ikke
// gjør git-treet skittent og en fersk klone alltid starter fra samme
// utgangspunkt. Se brief.md, Scope -> "hvor testdata og hemmeligheter skal ligge".
//
// Dette er bevisst en enkel fil-basert "database" for et kurs-forsøk — datalaget
// er skrevet slik at funksjonene under (ikke filformatet) er det resten av
// appen er avhengig av, så det kan byttes til en ekte database eller
// Tripletex-API senere uten redesign av UI/kalkulasjonslaget.

import { mkdirSync, existsSync, readFileSync, writeFileSync, copyFileSync } from "node:fs";
import { join } from "node:path";
import type { Consultant, Leader, Project, TimeEntry, PlannedWork } from "./types";

const SEED_DIR = join(process.cwd(), "data", "seed");
const RUNTIME_DIR = join(process.cwd(), "data", "runtime");

const FILER = [
  "consultants.json",
  "leaders.json",
  "projects.json",
  "timesheets.json",
  "plans.json",
  "meta.json",
] as const;

function sikreRuntimeInitialisert(): void {
  mkdirSync(RUNTIME_DIR, { recursive: true });
  for (const fil of FILER) {
    const mål = join(RUNTIME_DIR, fil);
    if (!existsSync(mål)) {
      const kilde = join(SEED_DIR, fil);
      if (existsSync(kilde)) {
        copyFileSync(kilde, mål);
      } else {
        writeFileSync(mål, "[]");
      }
    }
  }
}

function lesJSON<T>(fil: string): T {
  sikreRuntimeInitialisert();
  const innhold = readFileSync(join(RUNTIME_DIR, fil), "utf-8");
  return JSON.parse(innhold) as T;
}

function skrivJSON<T>(fil: string, data: T): void {
  sikreRuntimeInitialisert();
  writeFileSync(join(RUNTIME_DIR, fil), JSON.stringify(data, null, 2));
}

export interface Meta {
  asOfDate: string;
  generertMed?: string;
}

export function hentMeta(): Meta {
  return lesJSON<Meta>("meta.json");
}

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

export function hentProsjekter(): Project[] {
  return lesJSON<Project[]>("projects.json");
}

export function hentProsjektMap(): Map<string, Project> {
  return new Map(hentProsjekter().map((p) => [p.id, p]));
}

export function hentTimeføringer(konsulentId?: string): TimeEntry[] {
  const alle = lesJSON<TimeEntry[]>("timesheets.json");
  return konsulentId ? alle.filter((e) => e.konsulentId === konsulentId) : alle;
}

export function leggTilTimeføring(entry: Omit<TimeEntry, "id">): TimeEntry {
  const alle = lesJSON<TimeEntry[]>("timesheets.json");
  const nesteId = `e${alle.length > 0 ? Math.max(...alle.map((e) => Number(e.id.slice(1)) || 0)) + 1 : 1}`;
  const ny: TimeEntry = { ...entry, id: nesteId };
  alle.push(ny);
  skrivJSON("timesheets.json", alle);
  return ny;
}

export function hentPlaner(konsulentId?: string): PlannedWork[] {
  const alle = lesJSON<PlannedWork[]>("plans.json");
  return konsulentId ? alle.filter((p) => p.konsulentId === konsulentId) : alle;
}

export function hentPlan(konsulentId: string, måned: string): PlannedWork | undefined {
  return hentPlaner(konsulentId).find((p) => p.måned === måned);
}

/** Setter (oppretter eller oppdaterer) konsulentens deklarerte plan for en måned. */
export function settPlan(plan: PlannedWork): PlannedWork {
  const alle = lesJSON<PlannedWork[]>("plans.json");
  const idx = alle.findIndex(
    (p) => p.konsulentId === plan.konsulentId && p.måned === plan.måned,
  );
  if (idx >= 0) {
    alle[idx] = plan;
  } else {
    alle.push(plan);
  }
  skrivJSON("plans.json", alle);
  return plan;
}

export function hentKonsulenterForLeder(lederId: string): Consultant[] {
  return hentKonsulenter().filter((k) => k.lederId === lederId);
}
