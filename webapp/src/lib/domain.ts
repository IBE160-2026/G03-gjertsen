// Kobler sammen datalaget (store.ts) med kalender-, kapasitets- og
// beregningsreglene (calendar.ts, kapasitet.ts, calc.ts) til ferdige
// UtilizationSnapshot-er for UI-et. Konsulentens dashbord og
// teamoversikten henter tallene sine herfra — de henger sammen fordi de
// deler disse funksjonene og den samme underliggende dataen.

import { tilgjengeligeTimerForPeriode, leggTilDagerISO, førsteDagIMåned, førsteDagINesteMåned } from "./calendar";
import { beregnFaktureringsgrad, beregnVarsel, genererHint } from "./calc";
import {
  datoerIPeriode,
  fraværPerDag,
  planlagtIPeriode,
  tilgjengeligeTimerPåDag,
  årsstatus,
  type KapasitetGrunnlag,
} from "./kapasitet";
import {
  hentAsOfDate,
  hentKonsulent,
  hentPlanblokker,
  hentProsjektMap,
  hentTimeføringer,
} from "./store";
import type { KommendePeriode, TimeEntry, UtilizationSnapshot } from "./types";

const MÅNEDSNAVN = [
  "januar", "februar", "mars", "april", "mai", "juni",
  "juli", "august", "september", "oktober", "november", "desember",
];

/** YYYY-MM for måneden etter en gitt ISO-dato. */
export function nesteMåned(iso: string): string {
  const [year, month] = iso.split("-").map(Number);
  const d = new Date(year, month, 1); // month er 1-indeksert -> gir neste måned i 0-indeksert Date
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function månedNavn(måned: string): string {
  const [, m] = måned.split("-").map(Number);
  return MÅNEDSNAVN[m - 1];
}

/**
 * Perioden varselregelen vurderer (PRD §5 punkt 2): neste kalendermåned,
 * men i desember resten av desember — målet er årlig, så varselet skal
 * aldri blande to år.
 */
export function kommendePeriode(asOfDate: string): KommendePeriode {
  if (asOfDate.slice(5, 7) === "12") {
    return { fra: leggTilDagerISO(asOfDate, 1), til: `${asOfDate.slice(0, 4)}-12-31`, navn: "resten av desember" };
  }
  const måned = nesteMåned(asOfDate);
  return {
    fra: førsteDagIMåned(måned),
    til: leggTilDagerISO(førsteDagINesteMåned(måned), -1),
    navn: månedNavn(måned),
  };
}

/** Alt kapasitetsberegningene trenger for én konsulent. */
export function lagKapasitetGrunnlag(konsulentId: string): KapasitetGrunnlag | undefined {
  const konsulent = hentKonsulent(konsulentId);
  if (!konsulent) return undefined;
  return {
    føringer: hentTimeføringer(konsulentId),
    blokker: hentPlanblokker(konsulentId),
    prosjekter: hentProsjektMap(),
    mål: konsulent.mål,
    idag: hentAsOfDate(),
  };
}

/**
 * Siste 14 føringer fram til asOfDate, nyeste først — nok til å vise
 * konsulenten hva som nylig er ført, uten å sende hele årets datamengde.
 */
export function hentHistorikk(konsulentId: string): TimeEntry[] {
  const asOfDate = hentAsOfDate();
  return hentTimeføringer(konsulentId)
    .filter((e) => e.dato <= asOfDate)
    .sort((a, b) => (a.dato < b.dato ? 1 : a.dato > b.dato ? -1 : 0))
    .slice(0, 14);
}

/**
 * Beregner en fullstendig UtilizationSnapshot for en konsulent: faktureringsgrad
 * år-til-dato, varselregel mot kommende periode (basert på planblokkene), og
 * et regelbasert hint. Formlene: brief.md "Beregningsregler" + PRD §5.
 */
export function beregnSnapshot(konsulentId: string): UtilizationSnapshot | undefined {
  const g = lagKapasitetGrunnlag(konsulentId);
  if (!g) return undefined;
  const asOfDate = g.idag;
  const yearStart = `${asOfDate.slice(0, 4)}-01-01`;

  const fakturerbareTimerYTD = g.føringer
    .filter((e) => e.type === "fakturerbar" && e.dato >= yearStart && e.dato <= asOfDate)
    .reduce((s, e) => s + e.timer, 0);
  const fraværstimerYTD = g.føringer
    .filter((e) => (e.type === "ferie" || e.type === "sykdom") && e.dato >= yearStart && e.dato <= asOfDate)
    .reduce((s, e) => s + e.timer, 0);
  const tilgjengeligeTimerYTD = tilgjengeligeTimerForPeriode(
    yearStart,
    leggTilDagerISO(asOfDate, 1),
    fraværstimerYTD,
  );

  const periode = kommendePeriode(asOfDate);
  const fravær = fraværPerDag(g.føringer);
  const dagerIPerioden = datoerIPeriode(periode.fra, periode.til);
  const tilgjengeligeTimerPeriode = dagerIPerioden.reduce((s, d) => s + tilgjengeligeTimerPåDag(d, fravær), 0);
  const arbeidsdagerIPerioden = dagerIPerioden.filter((d) => tilgjengeligeTimerPåDag(d, fravær) > 0).length;

  const plan = planlagtIPeriode(g, periode.fra, periode.til);

  const faktureringsgradYTD = beregnFaktureringsgrad({ fakturerbareTimerYTD, tilgjengeligeTimerYTD });
  const varsel = beregnVarsel({
    mål: g.mål,
    tilgjengeligeTimerYTDInklKommendeMåned: tilgjengeligeTimerYTD + tilgjengeligeTimerPeriode,
    fakturerbareTimerYTD,
    planlagtFakturerbareTimerKommendeMåned: plan.fakturerbart,
  });

  // Hintet foreslår mer tid på det fakturerbare prosjektet med mest planlagt tid.
  const hovedprosjekt = [...plan.perProsjekt.entries()]
    .filter(([id]) => g.prosjekter.get(id)?.fakturerbar)
    .sort((a, b) => b[1] - a[1])[0];

  const hint = genererHint({
    etterslepTimer: varsel.etterslepTimer,
    gjenståendeVirkedager: arbeidsdagerIPerioden,
    prosjektNavn: hovedprosjekt ? g.prosjekter.get(hovedprosjekt[0])?.navn : undefined,
    måned: periode.navn,
    kanNåMåletIÅr: årsstatus(g).kanNåMålet,
  });

  const severity: UtilizationSnapshot["severity"] = !varsel.varselUtløst
    ? "good"
    : varsel.etterslepTimer / Math.max(1, tilgjengeligeTimerPeriode) > 0.5
      ? "critical"
      : "warning";

  return {
    konsulentId,
    beregnetPer: asOfDate,
    tilgjengeligeTimerYTD,
    fakturerbareTimerYTD,
    faktureringsgradYTD,
    mål: g.mål,
    forventetFakturerbareTimerYTD: g.mål * tilgjengeligeTimerYTD,
    kommendePeriode: periode,
    planlagtFakturerbareTimerKommendePeriode: plan.fakturerbart,
    varselUtløst: varsel.varselUtløst,
    etterslepTimer: varsel.etterslepTimer,
    hint,
    severity,
  };
}
