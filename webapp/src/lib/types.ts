// Domain-typer for faktureringsassistenten.
// Krav: _bmad-output/planning-artifacts/prds/prd-ibe-160-ai-project-2026-12-09/prd.md
// (begrepene i §3 Glossary). Beregningsreglene: brief.md, "Beregningsregler",
// med endringene i PRD §5.

export type TimeEntryType = "fakturerbar" | "internt" | "ferie" | "sykdom";

export interface Portfolio {
  id: string;
  navn: string;
  /** Porteføljelederen (en Leader med rolle "porteføljeleder"). */
  lederId: string;
}

export interface Project {
  id: string;
  navn: string;
  kunde: string;
  /** Om timer loggført på dette prosjektet teller som fakturerbare. */
  fakturerbar: boolean;
  /** Porteføljen prosjektet hører til. null for interne prosjekter og prosjekter fra integrasjoner. */
  portefoljeId: string | null;
  /** Satt når porteføljelederen har merket prosjektet som ledig (PRD FR-16). */
  åpen?: { timerPerUke: number; notat?: string; åpnet: string };
}

export interface Consultant {
  id: string;
  navn: string;
  /** Årlig faktureringsmål, f.eks. 0.8 for 80 %. Overridable per konsulent. */
  mål: number;
}

export type LederRolle = "daglig-leder" | "porteføljeleder";

export interface Leader {
  id: string;
  navn: string;
  rolle: LederRolle;
}

export type Rolle = "konsulent" | LederRolle;

/** Den innloggede testbrukeren (PRD FR-20). */
export interface Bruker {
  id: string;
  navn: string;
  rolle: Rolle;
}

export type TimeKilde = "clockify" | "tripletex";

export interface TimeEntry {
  id: string;
  konsulentId: string;
  /** ISO-dato, f.eks. 2026-03-17 */
  dato: string;
  prosjektId: string | null;
  timer: number;
  type: TimeEntryType;
  /** Hvor føringen kom fra. Mangler for seed-data og manuelt førte timer. */
  kilde?: TimeKilde;
  /**
   * Føringens id i den eksterne kilden — brukes for å unngå duplikater ved
   * synk. For manuelle føringer som er skrevet til Tripletex er dette
   * Tripletex-id-en (PRD FR-23).
   */
  eksternId?: string;
  /** Kun manuelle føringer når Tripletex er koblet til (PRD FR-23). */
  sendStatus?: "sendt" | "ikke-sendt";
  /** Tripletex sin begrunnelse når sendStatus er "ikke-sendt". */
  sendFeil?: string;
  /** Tripletex sin versjon av føringen — sendes med ved endring. */
  eksternVersjon?: number;
}

/** Planlagte timer på et prosjekt, på en hel uke eller én dag (PRD FR-4). */
export interface PlanBlokk {
  id: string;
  konsulentId: string;
  prosjektId: string;
  omfang: "uke" | "dag";
  /** Mandagen i uka for omfang "uke", ellers selve dagen. ISO-dato. */
  dato: string;
  timer: number;
}

export interface Melding {
  id: string;
  fraId: string;
  tilId: string;
  tekst: string;
  /** ISO-tidspunkt. */
  sendt: string;
  lest: boolean;
  /** Satt når meldingen er en bli-med-forespørsel (PRD FR-18). */
  forespørselId?: string;
}

export interface BliMedForespørsel {
  id: string;
  konsulentId: string;
  prosjektId: string;
  status: "venter" | "godtatt" | "avslått";
  opprettet: string;
}

/** Perioden varselregelen vurderer (PRD §5 punkt 2). */
export interface KommendePeriode {
  /** Første dag, ISO-dato. */
  fra: string;
  /** Siste dag (inklusiv), ISO-dato. */
  til: string;
  /** F.eks. "november" eller "resten av desember". */
  navn: string;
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
  /** Forventet ytelse: mål × tilgjengelige timer YTD (PRD Glossary). */
  forventetFakturerbareTimerYTD: number;
  kommendePeriode: KommendePeriode;
  planlagtFakturerbareTimerKommendePeriode: number;
  varselUtløst: boolean;
  etterslepTimer: number;
  hint: string;
  /**
   * "good" = på/over mål. "warning"/"critical" = varsel utløst, gradert etter
   * hvor stor andel av kommende periodes tilgjengelige timer etterslepet utgjør
   * (>50 % av kapasiteten = critical, se domain.ts).
   */
  severity: "good" | "warning" | "critical";
}
