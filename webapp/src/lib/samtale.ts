// Reglene bak «Snakk om uka di» (PRD FR-27): grunnlaget samtalen bygger på,
// et regelbasert ukeforslag, og kontrollen av alle planforslag — også de som
// kommer fra språkmodellen. Rene funksjoner uten datalag og nettverk.

import { leggTilDagerISO } from "./calendar";
import { timer as t, tall } from "./format";
import {
  datoerIPeriode,
  fordelPlanblokker,
  fraværPerDag,
  førstePlanuke,
  mandagIUke,
  projisertFaktureringsgrad,
  tilgjengeligeTimerPåDag,
  ukenummer,
  årsstatus,
  type KapasitetGrunnlag,
  type Årsstatus,
} from "./kapasitet";
import type { PlanBlokk, Project, UtilizationSnapshot } from "./types";

/** Samtalen kan planlegge i de fire ukene oversikten viser. */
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
  planlagt: { prosjektId: string; navn: string; timer: number }[];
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
  const sisteDag = leggTilDagerISO(førstePlanuke(g), ANTALL_UKER * 7 - 1);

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
        planlagt: blokker.map((p) => ({ prosjektId: p.prosjektId, navn: g.prosjekter.get(p.prosjektId)?.navn ?? p.prosjektId, timer: rund(p.timer) })),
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
 *
 * Med `erstatterUke` er forslaget hele den nye planen for den uka: da er all
 * arbeidstid i uka tilgjengelig, og dager i andre uker er ikke lov.
 */
export function kontrollerPlan(forslag: unknown, s: SamtaleGrunnlag, erstatterUke?: number): { linjer: PlanLinje[]; endret: boolean } {
  if (!Array.isArray(forslag)) return { linjer: [], endret: forslag !== undefined && forslag !== null };
  const ledig = new Map(
    s.dager.map((d) => [d.dato, erstatterUke === undefined ? d.ledig : d.ukenr === erstatterUke ? halvtimerNed(d.tilgjengelig) : 0]),
  );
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

/** Planblokkene som styrer resten av uka: det en ny plan for uka erstatter. */
export function ukasBlokker(g: KapasitetGrunnlag, s: SamtaleGrunnlag, ukenr: number): PlanBlokk[] {
  const dag = s.dager.find((d) => d.ukenr === ukenr);
  if (!dag) return [];
  const mandag = mandagIUke(dag.dato);
  const søndag = leggTilDagerISO(mandag, 6);
  return g.blokker.filter((b) => (b.omfang === "uke" ? b.dato === mandag : b.dato >= g.idag && b.dato >= mandag && b.dato <= søndag));
}

/** Endrer seg når blokkene gjør det, så en plan som er endret i mellomtiden ikke overskrives. */
export function blokkVersjon(blokker: PlanBlokk[]): string {
  return blokker.map((b) => [b.id, b.prosjektId, b.omfang, b.dato, b.timer].join(":")).sort().join("|");
}

/** Årsprognosen hvis planlinjene legges til, og blokkene i `fjernes` tas bort. */
export function prognoseMedPlan(g: KapasitetGrunnlag, linjer: PlanLinje[], fjernes: PlanBlokk[] = []): number {
  const nye = linjer.map((l, i) => ({ ...l, id: `forslag-${i}`, konsulentId: "", omfang: "dag" as const }));
  return projisertFaktureringsgrad({ ...g, blokker: [...g.blokker.filter((b) => !fjernes.includes(b)), ...nye] }, `${g.idag.slice(0, 4)}-12-31`);
}

export interface Samtalesvar {
  svar: string;
  plan: PlanLinje[];
  /** Ukenummeret når `plan` er hele den nye planen for en uke som alt er planlagt. */
  erstatterUke?: number;
  oppfølging: string[];
}

/** Forrige planforslag i samtalen, som «endre til 2 timer» viser til. */
export interface ForrigePlan {
  linjer: PlanLinje[];
  erstatterUke?: number;
  /** Godkjent: timene ligger alt i grunnlaget. */
  lagret: boolean;
}

const STRUKTUR = "Hjelp meg å strukturere uka";
const HVORFOR = "Hvorfor får jeg dette hintet?";
const LEDIGE = "Hvilke prosjekter er ledige?";
const KORTERE = "Endre til 5 timer hver dag";

/** Uka som nevnes («uke 52», «neste uke»). `\b` hindrer at «bruke 7,5 t» leses som uke 7. */
function nevntUke(q: string, s: SamtaleGrunnlag): number | undefined {
  const nr = q.match(/\buke\s*(\d{1,2})\b(?![.,]\d)/);
  if (nr) return Number(nr[1]);
  return /\bneste uke/.test(q) ? ukenummer(leggTilDagerISO(s.idag, 7)) : undefined;
}

/** Prosjektet som nevnes med første ord i navnet, f.eks. «internt» eller «kjernebank». */
function nevntProsjekt(q: string, s: SamtaleGrunnlag): SamtaleProsjekt | undefined {
  const ord = q.split(/[^a-zæøå0-9]+/);
  return s.prosjekter.find((p) => {
    const første = p.navn.toLowerCase().split(/[^a-zæøå0-9]+/)[0];
    return ord.some((o) => o === første || (første.length >= 5 && o.startsWith(første)));
  });
}

/**
 * Endringer i en uke: «endre til 2t hver dag», «4 timer på tirsdag», «hold
 * fredag til internt», «fjern onsdag». Svarer med hele den nye planen for uka,
 * eller undefined når meldingen ikke er en endring.
 */
function endreUke(q: string, s: SamtaleGrunnlag, forrige?: ForrigePlan): Samtalesvar | undefined {
  if (/^\s*(hvorfor|hvordan|hva|når|hvor)\b/.test(q)) return undefined;
  const tallene = [...q.matchAll(/(\btil\s+)?(\d+(?:[.,]\d+)?)\s*(?:t|timer?)\b/g)];
  const valgt = tallene.find((m) => m[1]) ?? tallene.at(-1);
  const ønsket = valgt ? Number(valgt[2].replace(",", ".")) : undefined;
  const fjern = /\b(fjern|tøm|slett|dropp|fri)\b/.test(q);
  const prosjekt = nevntProsjekt(q, s);
  const nevnteDager = UKEDAGER.filter((d) => q.includes(d));
  const bytt = prosjekt !== undefined && (nevnteDager.length > 0 || /\b(bytt|heller)\b/.test(q));
  if (ønsket === undefined && !fjern && !bytt) return undefined;

  const ukenr = nevntUke(q, s) ?? s.dager.find((d) => d.dato === forrige?.linjer[0]?.dato)?.ukenr ?? forrige?.erstatterUke ?? s.dager[0]?.ukenr;
  const uka = s.dager.filter((d) => d.ukenr === ukenr);
  const dager = uka.filter((d) => nevnteDager.length === 0 || nevnteDager.includes(d.ukedag));
  if (dager.length === 0) {
    return { svar: `Jeg finner ingen arbeidstid å planlegge der i uke ${ukenr}. Prøv en annen dag eller uke.`, plan: [], oppfølging: [STRUKTUR, HVORFOR] };
  }

  // Utgangspunktet: planen som ligger inne, pluss forslaget som ikke er godkjent ennå.
  const aktuell = forrige && !forrige.lagret ? forrige : undefined;
  const plan = new Map(
    uka.map((d) => {
      const lagret = aktuell && aktuell.erstatterUke === ukenr ? [] : d.planlagt.map((p) => ({ prosjektId: p.prosjektId, timer: halvtimer(p.timer) }));
      const foreslått = aktuell?.linjer.filter((l) => l.dato === d.dato).map((l) => ({ prosjektId: l.prosjektId, timer: l.timer })) ?? [];
      return [d.dato, [...lagret, ...foreslått]] as [string, { prosjektId: string; timer: number }[]];
    }),
  );
  const sum = (linjer: { timer: number }[]) => linjer.reduce((x, l) => x + l.timer, 0);
  const perProsjekt = new Map<string, number>();
  for (const l of [...plan.values()].flat()) perProsjekt.set(l.prosjektId, (perProsjekt.get(l.prosjektId) ?? 0) + l.timer);
  const hovedId = prosjekt?.id ?? [...perProsjekt].sort((a, b) => b[1] - a[1])[0]?.[0] ?? s.prosjekter.find((p) => p.fakturerbar)?.id;
  if (!hovedId) return undefined;

  let forTrangt = false;
  for (const d of dager) {
    const nå = plan.get(d.dato)!;
    const plass = halvtimerNed(d.tilgjengelig);
    if (ønsket !== undefined && ønsket > 0) {
      // Uten prosjektnavn endres det dagen alt brukes mest på.
      const id = prosjekt?.id ?? [...nå].sort((a, b) => b.timer - a.timer)[0]?.prosjektId ?? hovedId;
      const andre = nå.filter((l) => l.prosjektId !== id);
      const timer = Math.min(halvtimerNed(ønsket), Math.max(0, plass - sum(andre)));
      if (timer < ønsket) forTrangt = true;
      plan.set(d.dato, [...andre, { prosjektId: id, timer }]);
    } else if (fjern || ønsket === 0) {
      plan.set(d.dato, prosjekt ? nå.filter((l) => l.prosjektId !== prosjekt.id) : []);
    } else {
      plan.set(d.dato, [{ prosjektId: hovedId, timer: Math.min(plass, sum(nå) || plass) }]);
    }
  }

  const linjer = uka.flatMap((d) => plan.get(d.dato)!.filter((l) => l.timer > 0).map((l) => ({ dato: d.dato, ...l })));
  const ledig = uka.reduce((x, d) => x + halvtimerNed(d.tilgjengelig), 0) - sum(linjer);
  const harPlan = uka.some((d) => d.planlagt.length > 0);
  if (linjer.length === 0 && !harPlan) {
    return { svar: `Da er det ingenting å planlegge i uke ${ukenr}.`, plan: [], oppfølging: [STRUKTUR, HVORFOR] };
  }
  const svar = [
    linjer.length > 0 ? `Her er en ny plan for uke ${ukenr} på ${t(sum(linjer))} timer.` : `Da tømmer jeg planen for uke ${ukenr}.`,
    forTrangt ? "Noen dager har ikke plass til alt du ba om." : "",
    ledig > 0 ? `${t(ledig)} timer i uka blir stående ledige.` : "",
    harPlan && linjer.length > 0 ? "Den erstatter planen som ligger inne, når du godkjenner." : "",
  ];
  return {
    svar: svar.filter(Boolean).join(" "),
    plan: linjer,
    erstatterUke: harPlan ? ukenr : undefined,
    oppfølging: [prosjekt?.fakturerbar === false ? KORTERE : "Hold fredag til internt", HVORFOR],
  };
}

/** Svar uten språkmodell: kjenner igjen de vanligste spørsmålene. */
export function regelsvar(spørsmål: string, s: SamtaleGrunnlag, forrige?: ForrigePlan): Samtalesvar {
  const q = spørsmål.toLowerCase();

  const endring = endreUke(q, s, forrige);
  if (endring) return endring;

  if (/strukturer|planlegg|\bfyll|\buke|\buka\b/.test(q)) {
    const ønsket = nevntUke(q, s);
    const plan = foreslåUkeplan(s, ønsket);
    if (plan.length === 0) {
      const hvor = ønsket ? `uke ${ønsket}` : "de neste ukene";
      return {
        svar: `Jeg finner ingen ledig tid å fylle i ${hvor}. Vil du endre noe som alt er planlagt, kan du for eksempel skrive «5 timer hver dag» eller «hold fredag til internt».`,
        plan,
        oppfølging: [KORTERE, HVORFOR],
      };
    }
    const ukenr = s.dager.find((d) => d.dato === plan[0].dato)!.ukenr;
    const sum = plan.reduce((x, l) => x + l.timer, 0);
    const navn = [...new Set(plan.map((l) => s.prosjekter.find((p) => p.id === l.prosjektId)!.navn))];
    return {
      svar: `Du har ${t(sum)} ledige timer i uke ${ukenr}. Jeg foreslår å bruke dem på ${navn.join(" og ")}, som du har jobbet mest med i det siste${navn.length > 1 ? ", med hele dager per prosjekt så du slipper å bytte så ofte" : ""}. Er det for mye, kan du be om færre timer per dag.`,
      plan,
      oppfølging: [KORTERE, HVORFOR, LEDIGE],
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

function halvtimer(x: number): number {
  return Math.round(x * 2) / 2;
}

function halvtimerNed(x: number): number {
  // Liten margin, så 7,499999 fra jevn fordeling av ukeblokker blir 7,5.
  return Math.max(0, Math.floor(x * 2 + 1e-6) / 2);
}
