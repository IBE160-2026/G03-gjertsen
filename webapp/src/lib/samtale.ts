// Reglene bak «Snakk om uka di» (PRD FR-27): grunnlaget samtalen bygger på,
// et regelbasert ukeforslag, og kontrollen av alle planforslag — også de som
// kommer fra språkmodellen. Rene funksjoner uten datalag og nettverk.

import { leggTilDagerISO } from "./calendar";
import { timer as t, tall } from "./format";
import {
  datoerIPeriode,
  fordelPlanblokker,
  fraværPerDag,
  mandagIUke,
  projisertFaktureringsgrad,
  tilgjengeligeTimerPåDag,
  ukenummer,
  årsstatus,
  type KapasitetGrunnlag,
  type Årsstatus,
} from "./kapasitet";
import type { Project, UtilizationSnapshot } from "./types";

/** Samtalen kan planlegge i inneværende uke og de tre neste, som oversikten viser. */
const ANTALL_UKER = 4;
const UKEDAGER = ["mandag", "tirsdag", "onsdag", "torsdag", "fredag", "lørdag", "søndag"];

export interface PlanLinje {
  dato: string;
  prosjektId: string;
  timer: number;
}

export interface SamtaleDag {
  dato: string;
  ukenr: number;
  ukedag: string;
  tilgjengelig: number;
  planlagt: { navn: string; timer: number }[];
  /** Timer uten plan, rundet ned til nærmeste halvtime. */
  ledig: number;
}

export interface SamtaleProsjekt {
  id: string;
  navn: string;
  fakturerbar: boolean;
  /** Egne førte timer siste 90 dager. */
  timerSiste90: number;
}

export interface SamtaleGrunnlag extends Årsstatus {
  idag: string;
  mål: number;
  faktureringsgrad: number;
  hint: string;
  dager: SamtaleDag[];
  /** Prosjektene konsulenten kan planlegge på i samtalen. */
  prosjekter: SamtaleProsjekt[];
  /** Ledige prosjekter konsulenten må be om å bli med på først (FR-18). */
  ledigeProsjekter: { navn: string; timerPerUke: number }[];
}

export function lagSamtaleGrunnlag(
  g: KapasitetGrunnlag,
  snapshot: Pick<UtilizationSnapshot, "hint" | "faktureringsgradYTD">,
  mineProsjekter: Project[],
  ledigeProsjekter: Project[],
): SamtaleGrunnlag {
  const fravær = fraværPerDag(g.føringer);
  const plan = fordelPlanblokker(g.blokker, g.idag, fravær);
  const sisteDag = leggTilDagerISO(mandagIUke(g.idag), ANTALL_UKER * 7 - 1);

  const dager = datoerIPeriode(g.idag, sisteDag).flatMap((dato): SamtaleDag[] => {
    const tilgjengelig = tilgjengeligeTimerPåDag(dato, fravær);
    if (tilgjengelig <= 0) return [];
    const blokker = plan.get(dato) ?? [];
    const opptatt = blokker.reduce((s, p) => s + p.timer, 0);
    return [
      {
        dato,
        ukenr: ukenummer(dato),
        ukedag: UKEDAGER[(new Date(`${dato}T00:00:00`).getDay() + 6) % 7],
        tilgjengelig,
        planlagt: blokker.map((p) => ({ navn: g.prosjekter.get(p.prosjektId)?.navn ?? p.prosjektId, timer: rund(p.timer) })),
        ledig: halvtimerNed(tilgjengelig - opptatt),
      },
    ];
  });

  const fra90 = leggTilDagerISO(g.idag, -90);
  const timerPerProsjekt = new Map<string, number>();
  for (const e of g.føringer) {
    if (e.prosjektId && e.dato >= fra90 && e.dato <= g.idag) {
      timerPerProsjekt.set(e.prosjektId, (timerPerProsjekt.get(e.prosjektId) ?? 0) + e.timer);
    }
  }

  return {
    idag: g.idag,
    mål: g.mål,
    faktureringsgrad: snapshot.faktureringsgradYTD,
    hint: snapshot.hint,
    ...årsstatus(g),
    dager,
    prosjekter: mineProsjekter
      .map((p) => ({ id: p.id, navn: p.navn, fakturerbar: p.fakturerbar, timerSiste90: rund(timerPerProsjekt.get(p.id) ?? 0) }))
      .sort((a, b) => b.timerSiste90 - a.timerSiste90),
    ledigeProsjekter: ledigeProsjekter.flatMap((p) => (p.åpen ? [{ navn: p.navn, timerPerUke: p.åpen.timerPerUke }] : [])),
  };
}

/**
 * Regelbasert ukeforslag: fyller de ledige timene i første uke med ledig tid
 * (eller ønsket uke) med de to fakturerbare prosjektene konsulenten har jobbet
 * mest med. Hele dager per prosjekt, så det blir lite bytting.
 */
export function foreslåUkeplan(s: SamtaleGrunnlag, ønsketUke?: number): PlanLinje[] {
  const ukenr = ønsketUke ?? s.dager.find((d) => d.ledig > 0)?.ukenr;
  const dager = s.dager.filter((d) => d.ukenr === ukenr && d.ledig > 0);
  const [første, andre] = s.prosjekter.filter((p) => p.fakturerbar);
  if (dager.length === 0 || !første) return [];

  const totalt = dager.reduce((sum, d) => sum + d.ledig, 0);
  let fordelt = 0;
  return dager.map((d) => {
    const prosjekt = andre && fordelt >= totalt * 0.6 ? andre : første;
    fordelt += d.ledig;
    return { dato: d.dato, prosjektId: prosjekt.id, timer: d.ledig };
  });
}

/**
 * Kontrollerer et planforslag mot grunnlaget: bare kjente prosjekter, bare
 * dager med ledig tid, hele halvtimer, og aldri mer enn det er plass til.
 * `endret` er true når noe måtte fjernes eller kortes ned.
 */
export function kontrollerPlan(forslag: unknown, s: SamtaleGrunnlag): { linjer: PlanLinje[]; endret: boolean } {
  if (!Array.isArray(forslag)) return { linjer: [], endret: forslag !== undefined && forslag !== null };
  const ledig = new Map(s.dager.map((d) => [d.dato, d.ledig]));
  const prosjekter = new Set(s.prosjekter.map((p) => p.id));
  const linjer: PlanLinje[] = [];
  let endret = false;

  for (const rad of forslag) {
    const { dato, prosjektId, timer } = (rad ?? {}) as Record<string, unknown>;
    if (
      typeof dato !== "string" ||
      typeof prosjektId !== "string" ||
      !prosjekter.has(prosjektId) ||
      typeof timer !== "number" ||
      !Number.isFinite(timer)
    ) {
      endret = true;
      continue;
    }
    const plass = ledig.get(dato) ?? 0;
    const godkjent = Math.min(halvtimerNed(timer), plass);
    if (godkjent !== timer) endret = true;
    if (godkjent <= 0) continue;
    ledig.set(dato, plass - godkjent);
    const finnes = linjer.find((l) => l.dato === dato && l.prosjektId === prosjektId);
    if (finnes) finnes.timer += godkjent;
    else linjer.push({ dato, prosjektId, timer: godkjent });
  }
  linjer.sort((a, b) => (a.dato < b.dato ? -1 : a.dato > b.dato ? 1 : 0));
  return { linjer, endret };
}

/** Årsprognosen hvis planlinjene legges til. */
export function prognoseMedPlan(g: KapasitetGrunnlag, linjer: PlanLinje[]): number {
  const nye = linjer.map((l, i) => ({ ...l, id: `forslag-${i}`, konsulentId: "", omfang: "dag" as const }));
  return projisertFaktureringsgrad({ ...g, blokker: [...g.blokker, ...nye] }, `${g.idag.slice(0, 4)}-12-31`);
}

export interface Samtalesvar {
  svar: string;
  plan: PlanLinje[];
  oppfølging: string[];
}

const STRUKTUR = "Hjelp meg å strukturere uka";
const HVORFOR = "Hvorfor får jeg dette hintet?";
const LEDIGE = "Hvilke prosjekter er ledige?";

/** Svar uten språkmodell: kjenner igjen de vanligste spørsmålene. */
export function regelsvar(spørsmål: string, s: SamtaleGrunnlag): Samtalesvar {
  const q = spørsmål.toLowerCase();

  if (/strukturer|planlegg|fyll|uke|uka/.test(q)) {
    const nevnt = q.match(/uke\s*(\d{1,2})/);
    const ønsket = nevnt ? Number(nevnt[1]) : undefined;
    const plan = foreslåUkeplan(s, ønsket);
    if (plan.length === 0) {
      const hvor = ønsket ? `uke ${ønsket}` : "de neste ukene";
      return {
        svar: `Jeg finner ingen ledig tid å fylle i ${hvor}. Vil du endre noe som alt er planlagt, gjør du det i planleggeren.`,
        plan,
        oppfølging: [HVORFOR, LEDIGE],
      };
    }
    const ukenr = s.dager.find((d) => d.dato === plan[0].dato)!.ukenr;
    const sum = plan.reduce((x, l) => x + l.timer, 0);
    const navn = [...new Set(plan.map((l) => s.prosjekter.find((p) => p.id === l.prosjektId)!.navn))].join(" og ");
    return {
      svar: `Du har ${t(sum)} ledige timer i uke ${ukenr}. Jeg foreslår å bruke dem på ${navn}, som du har jobbet mest med i det siste, med hele dager per prosjekt så du slipper å bytte så ofte. Passer det?`,
      plan,
      oppfølging: [HVORFOR, LEDIGE],
    };
  }

  if (/hvorfor|hint|mål|bak|etterslep|ligger/.test(q)) {
    const status = `Du ligger på ${tall(s.faktureringsgrad * 100)} % mot et mål på ${tall(s.mål * 100, 0)} %. Med planen du har nå, ender året på ${tall(s.årsprognose * 100)} %.`;
    const videre =
      s.manglerIÅr <= 0
        ? "Da når du årsmålet."
        : s.kanNåMålet
          ? `Da mangler du ${t(s.manglerIÅr)} fakturerbare timer, og det er plass til dem før nyttår.`
          : `Da mangler du ${t(s.manglerIÅr)} fakturerbare timer, men det er bare plass til ${t(s.romIÅr)} til før nyttår. Målet kan altså ikke nås i år, men hver fakturerbar time hjelper.`;
    return { svar: `${status} ${videre}`, plan: [], oppfølging: [STRUKTUR, LEDIGE] };
  }

  if (/prosjekt|ledig/.test(q)) {
    const liste = s.ledigeProsjekter.map((p) => `${p.navn} (${t(p.timerPerUke)} t per uke)`).join(", ");
    return {
      svar: liste
        ? `Disse prosjektene trenger folk: ${liste}. Du kan be om å bli med under «Ledige prosjekter».`
        : "Det er ingen nye ledige prosjekter for deg akkurat nå.",
      plan: [],
      oppfølging: [STRUKTUR, HVORFOR],
    };
  }

  return {
    svar: "Jeg kan hjelpe deg med å strukturere uka, forklare hintet eller finne ledige prosjekter. Hva vil du begynne med?",
    plan: [],
    oppfølging: [STRUKTUR, HVORFOR, LEDIGE],
  };
}

function rund(x: number): number {
  return Math.round(x * 10) / 10;
}

function halvtimerNed(x: number): number {
  // Liten margin, så 7,499999 fra jevn fordeling av ukeblokker blir 7,5.
  return Math.max(0, Math.floor(x * 2 + 1e-6) / 2);
}
