// Domain-typer for faktureringsassistenten.
// Se product brief: _bmad-output/planning-artifacts/briefs/brief-ibe-160-ai-project-2026-09-13/brief.md
// (seksjon "Beregningsregler") for forretningsreglene disse typene støtter.

export type TimeEntryType = "fakturerbar" | "internt" | "ferie" | "sykdom";

export interface Project {
  id: string;
  navn: string;
  kunde: string;
  /** Om timer loggført på dette prosjektet teller som fakturerbare. */
  fakturerbar: boolean;
}

export interface Consultant {
  id: string;
  navn: string;
  /** Årlig faktureringsmål, f.eks. 0.8 for 80 %. Overridable per konsulent. */
  mål: number;
  lederId: string;
}

export interface Leader {
  id: string;
  navn: string;
}

export interface TimeEntry {
  id: string;
  konsulentId: string;
  /** ISO-dato, f.eks. 2026-03-17 */
  dato: string;
  prosjektId: string | null;
  timer: number;
  type: TimeEntryType;
}

/** Ett valgt element i konsulentens deklarerte plan for en kommende måned. */
export interface PlanValg {
  prosjektId: string;
  timerPerDag: number;
}

export interface PlannedWork {
  konsulentId: string;
  /** Måned på formen YYYY-MM, f.eks. "2026-11" */
  måned: string;
  valg: PlanValg[];
}

/** Resultatet av faktureringsgrad- og varselberegningen for én konsulent. */
export interface UtilizationSnapshot {
  konsulentId: string;
  /** "as of"-dato for beregningen, ISO-dato. */
  beregnetPer: string;
  tilgjengeligeTimerYTD: number;
  fakturerbareTimerYTD: number;
  faktureringsgradYTD: number;
  mål: number;
  /** Kommende måned som varselregelen er evaluert mot, YYYY-MM. */
  kommendeMåned: string;
  varselUtløst: boolean;
  etterslepTimer: number;
  hint: string;
  /**
   * "good" = på/over mål. "warning"/"critical" = varsel utløst, gradert etter
   * hvor stor andel av kommende måneds tilgjengelige timer etterslepet utgjør
   * (>50 % av kommende måneds kapasitet = critical, se domain.ts).
   */
  severity: "good" | "warning" | "critical";
}
