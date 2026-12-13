// Kjernelogikk: faktureringsgrad, varselregel og hint-forslag.
// Alt her er rent regelbasert og deterministisk — se brief.md, "AI-rolle (presisert)":
// en eventuell språkmodell brukes KUN til å omformulere teksten fra genererHint(),
// aldri til selve beregningen. Se tests/calc.test.ts for fasiteksemplene fra
// tilbakemelding-product-brief.md som disse funksjonene er testet mot.

import { STANDARD_ARBEIDSDAG_TIMER } from "./calendar";

export interface FaktureringsgradInput {
  fakturerbareTimerYTD: number;
  tilgjengeligeTimerYTD: number;
}

/**
 * Rullerende år-til-dato faktureringsgrad (ikke et snitt av enkeltmåneder).
 * Formel fra Beregningsregler: fakturerbare timer YTD / tilgjengelige timer YTD.
 */
export function beregnFaktureringsgrad({
  fakturerbareTimerYTD,
  tilgjengeligeTimerYTD,
}: FaktureringsgradInput): number {
  if (tilgjengeligeTimerYTD <= 0) return 0;
  return fakturerbareTimerYTD / tilgjengeligeTimerYTD;
}

export interface VarselInput {
  mål: number;
  /** Tilgjengelige timer år-til-dato, inkludert den kommende måneden som vurderes. */
  tilgjengeligeTimerYTDInklKommendeMåned: number;
  fakturerbareTimerYTD: number;
  /** Konsulentens deklarerte planlagte fakturerbare timer for den kommende måneden. */
  planlagtFakturerbareTimerKommendeMåned: number;
}

export interface VarselResultat {
  timerSomTrengs: number;
  projisertFakturerbareTimer: number;
  /** true hvis projisert ligger STRENGT under timer som trengs (grensetilfellet = "på mål"). */
  varselUtløst: boolean;
  /** 0 hvis ikke under mål, ellers differansen som skal tas igjen. */
  etterslepTimer: number;
}

/**
 * Varselregel: utløser et proaktivt varsel før en kommende måned er omme,
 * basert på konsulentens deklarerte plan. Grensetilfellet (projisert nøyaktig
 * lik timer som trengs) regnes som "på mål", IKKE som varsel — strengt mindre
 * enn, se fasiteksempel 3 i brief.md.
 */
export function beregnVarsel({
  mål,
  tilgjengeligeTimerYTDInklKommendeMåned,
  fakturerbareTimerYTD,
  planlagtFakturerbareTimerKommendeMåned,
}: VarselInput): VarselResultat {
  const timerSomTrengs = mål * tilgjengeligeTimerYTDInklKommendeMåned;
  const projisertFakturerbareTimer =
    fakturerbareTimerYTD + planlagtFakturerbareTimerKommendeMåned;
  const varselUtløst = projisertFakturerbareTimer < timerSomTrengs;
  const etterslepTimer = Math.max(
    0,
    timerSomTrengs - projisertFakturerbareTimer,
  );
  return {
    timerSomTrengs,
    projisertFakturerbareTimer,
    varselUtløst,
    etterslepTimer,
  };
}

export interface HintInput {
  etterslepTimer: number;
  /** Gjenstående virkedager i den kommende måneden (fra "i dag" og ut måneden). */
  gjenståendeVirkedager: number;
  /** Navn på et prosjekt det er naturlig å foreslå mer tid på (valgfritt). */
  prosjektNavn?: string;
  måned?: string;
  /** false når årsmålet ikke kan nås før nyttår, selv med 100 % fakturerbar tid. */
  kanNåMåletIÅr?: boolean;
}

/**
 * Regelbasert hint-tekst (malsetning). Dette er alltid tilgjengelig uten
 * nøkkel/kostnad — se lib/llm.ts for et valgfritt lag som kan omformulere
 * denne teksten med en språkmodell, med denne malen som reserveløsning.
 */
export function genererHint({
  etterslepTimer,
  gjenståendeVirkedager,
  prosjektNavn,
  måned,
  kanNåMåletIÅr = true,
}: HintInput): string {
  const månedTekst = måned ? ` i ${måned}` : "";
  if (etterslepTimer <= 0) {
    return `Du ligger på eller over årsmålet. Fortsett som planlagt${månedTekst}, og hold et øye med tempoet videre.`;
  }
  const rundetEtterslep = norsk(Math.round(etterslepTimer * 10) / 10);
  // Årsmålet gjelder kalenderåret, så etterslepet kan ikke tas igjen neste år.
  if (!kanNåMåletIÅr) {
    const råd =
      gjenståendeVirkedager > 0
        ? `Hver fakturerbar time teller likevel, så planlegg den ledige tiden${månedTekst}.`
        : "Målet starter på nytt 1. januar.";
    return `Du ligger ${rundetEtterslep} timer bak årsmålet, og det er ikke nok arbeidstid igjen til å nå det i år. ${råd}`;
  }
  if (gjenståendeVirkedager <= 0) {
    return `Du ligger ${rundetEtterslep} timer bak årsmålet, og det er ingen gjenstående virkedager å fordele det på${månedTekst}. Vurder å ta igjen etterslepet i påfølgende måned.`;
  }
  const timerPerDagTall =
    Math.round((etterslepTimer / gjenståendeVirkedager) * 10) / 10;
  const timerPerDag = norsk(timerPerDagTall);
  const hvor = prosjektNavn ? ` på ${prosjektNavn}` : "";

  // Mer enn en hel arbeidsdag ekstra er ikke en reell anbefaling — da er
  // etterslepet for stort til å tas igjen i løpet av én måned, og hintet
  // bør si det ærlig i stedet for å foreslå et urealistisk timetall.
  if (timerPerDagTall > STANDARD_ARBEIDSDAG_TIMER) {
    const måneder = Math.ceil(etterslepTimer / (gjenståendeVirkedager * STANDARD_ARBEIDSDAG_TIMER));
    return `Du ligger ${rundetEtterslep} timer bak årsmålet — for mye til å ta igjen${månedTekst} alene, selv med 100 % fakturerbar tid. Planlegg for å ta igjen etterslepet over omtrent ${måneder} måneder${hvor}.`;
  }

  return `Du ligger ${rundetEtterslep} timer bak årsmålet. Hvis du legger ${timerPerDag} ekstra fakturerbar time/dag${hvor}${månedTekst}, tar du igjen etterslepet.`;
}

/** Tall med norsk desimalkomma, f.eks. 390,6. */
function norsk(x: number): string {
  return x.toLocaleString("nb-NO", { maximumFractionDigits: 1 });
}
