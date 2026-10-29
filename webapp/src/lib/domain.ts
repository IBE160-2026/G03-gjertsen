// Kobler sammen datalaget (store.ts) med kalender- og beregningsreglene
// (calendar.ts, calc.ts) til ferdige UtilizationSnapshot-er for UI-et.
// Dette er stedet "konsulentens dashbord" og "leder-dashbordet" begge henter
// tallene sine fra — de to flytene henger sammen fordi de deler denne
// funksjonen og den samme underliggende dataen.

import {
  tilgjengeligeTimerForPeriode,
  virkedagerIMåned,
  førsteDagIMåned,
  førsteDagINesteMåned,
} from "./calendar";
import { beregnFaktureringsgrad, beregnVarsel, genererHint } from "./calc";
import { hentKonsulent, hentPlan, hentProsjektMap, hentTimeføringer, hentMeta } from "./store";
import type { UtilizationSnapshot } from "./types";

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

export function måledNavn(måned: string): string {
  const [, m] = måned.split("-").map(Number);
  return MÅNEDSNAVN[m - 1];
}

/**
 * Beregner en fullstendig UtilizationSnapshot for en konsulent: faktureringsgrad
 * år-til-dato, varselregel mot kommende måned (basert på deklarert plan), og
 * et regelbasert hint. Se brief.md -> "Beregningsregler" for formlene.
 */
export function beregnSnapshot(konsulentId: string): UtilizationSnapshot | undefined {
  const konsulent = hentKonsulent(konsulentId);
  if (!konsulent) return undefined;

  const { asOfDate } = hentMeta();
  const year = Number(asOfDate.slice(0, 4));
  const yearStart = `${year}-01-01`;
  const dagenEtterAsOf = (() => {
    const d = new Date(asOfDate + "T00:00:00");
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  })();
  const kommendeMåned = nesteMåned(asOfDate);

  const entries = hentTimeføringer(konsulentId);
  const fakturerbareTimerYTD = entries
    .filter((e) => e.type === "fakturerbar" && e.dato <= asOfDate)
    .reduce((s, e) => s + e.timer, 0);
  const fraværstimerYTD = entries
    .filter((e) => (e.type === "ferie" || e.type === "sykdom") && e.dato <= asOfDate)
    .reduce((s, e) => s + e.timer, 0);

  const tilgjengeligeTimerYTD = tilgjengeligeTimerForPeriode(
    yearStart,
    dagenEtterAsOf,
    fraværstimerYTD,
  );
  const tilgjengeligeTimerKommendeMåned = tilgjengeligeTimerForPeriode(
    førsteDagIMåned(kommendeMåned),
    førsteDagINesteMåned(kommendeMåned),
    0, // ingen fravær registrert for en fremtidig måned i v1
  );

  const plan = hentPlan(konsulentId, kommendeMåned);
  const gjenståendeVirkedager = virkedagerIMåned(kommendeMåned);
  const planlagtFakturerbareTimerKommendeMåned = plan
    ? plan.valg.reduce((s, v) => s + v.timerPerDag * gjenståendeVirkedager, 0)
    : 0;

  const faktureringsgradYTD = beregnFaktureringsgrad({
    fakturerbareTimerYTD,
    tilgjengeligeTimerYTD,
  });

  const varsel = beregnVarsel({
    mål: konsulent.mål,
    tilgjengeligeTimerYTDInklKommendeMåned: tilgjengeligeTimerYTD + tilgjengeligeTimerKommendeMåned,
    fakturerbareTimerYTD,
    planlagtFakturerbareTimerKommendeMåned,
  });

  const prosjektMap = hentProsjektMap();
  const prosjektNavn = plan?.valg[0]
    ? prosjektMap.get(plan.valg[0].prosjektId)?.navn
    : undefined;

  const hint = genererHint({
    etterslepTimer: varsel.etterslepTimer,
    gjenståendeVirkedager,
    prosjektNavn,
    måned: måledNavn(kommendeMåned),
  });

  const severity: UtilizationSnapshot["severity"] = !varsel.varselUtløst
    ? "good"
    : varsel.etterslepTimer / Math.max(1, tilgjengeligeTimerKommendeMåned) > 0.5
      ? "critical"
      : "warning";

  return {
    konsulentId,
    beregnetPer: asOfDate,
    tilgjengeligeTimerYTD,
    fakturerbareTimerYTD,
    faktureringsgradYTD,
    mål: konsulent.mål,
    kommendeMåned,
    varselUtløst: varsel.varselUtløst,
    etterslepTimer: varsel.etterslepTimer,
    hint,
    severity,
  };
}
