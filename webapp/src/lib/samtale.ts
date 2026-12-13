// Reglene bak «Snakk om uka di» (PRD FR-27): grunnlaget samtalen bygger på,
// et regelbasert ukeforslag, og kontrollen av alle planforslag — også de som
// kommer fra språkmodellen. Rene funksjoner uten datalag og nettverk.

import { leggTilDagerISO, merkedag, STANDARD_ARBEIDSDAG_TIMER } from "./calendar";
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
const MÅNEDER = ["januar", "februar", "mars", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "desember"];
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
  /** Julaften eller nyttårsaften: arbeidstid, men forslag holder dagen fri. */
  merkedag?: string;
}

/** En måned framover: hva som er mulig, og hva målet krever. */
export interface SamtaleMåned {
  navn: string;
  /** Arbeidsdager fra og med i dag, uten helg, røde dager og fravær. */
  arbeidsdager: number;
  timer: number;
  /** Fakturerbare timer som svarer til målet denne måneden. */
  målTimer: number;
  planlagtFakturerbart: number;
}

export interface LedigProsjekt {
  id: string;
  navn: string;
  timerPerUke: number;
  notat?: string;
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
  ledigeProsjekter: LedigProsjekt[];
  /** Fakturerbare timer per arbeidsdag siste 90 dager: det som er realistisk. */
  vanligPerDag: number;
  /** Faktureringsgraden ved nyttår hvis ledig tid fylles i vanlig tempo. */
  realistiskPrognose: number;
  /** Røde dager, julaften og nyttårsaften på hverdager i ukene samtalen dekker. */
  merkedager: { dato: string; ukenr: number; ukedag: string; navn: string; rød: boolean }[];
  /** Inneværende måned og de to neste. */
  måneder: SamtaleMåned[];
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
        ukedag: ukedagFor(dato),
        merkedag: merkedag(dato)?.navn,
        tilgjengelig,
        planlagt: blokker.map((p) => ({ prosjektId: p.prosjektId, navn: g.prosjekter.get(p.prosjektId)?.navn ?? p.prosjektId, timer: rund(p.timer) })),
        ledig: halvtimerNed(tilgjengelig - opptatt),
      },
    ];
  });

  const fra90 = leggTilDagerISO(g.idag, -90);
  const timerPerProsjekt = new Map<string, number>();
  let fakturert90 = 0;
  for (const e of g.føringer) {
    if (e.type === "fakturerbar" && e.dato >= fra90 && e.dato < g.idag) fakturert90 += e.timer;
    if (e.prosjektId && e.dato >= fra90 && e.dato <= g.idag) {
      timerPerProsjekt.set(e.prosjektId, (timerPerProsjekt.get(e.prosjektId) ?? 0) + e.timer);
    }
  }

  const tilgjengelig = (datoer: string[]) => datoer.reduce((x, d) => x + tilgjengeligeTimerPåDag(d, fravær), 0);
  const tilgjengelig90 = tilgjengelig(datoerIPeriode(fra90, leggTilDagerISO(g.idag, -1)));
  const andel = tilgjengelig90 > 0 ? fakturert90 / tilgjengelig90 : g.mål;
  const vanligPerDag = Math.min(STANDARD_ARBEIDSDAG_TIMER, Math.max(0.5, halvtimer(andel * STANDARD_ARBEIDSDAG_TIMER)));

  const fakturerbartPlanlagt = (dato: string) =>
    (plan.get(dato) ?? []).filter((p) => g.prosjekter.get(p.prosjektId)?.fakturerbar).reduce((x, p) => x + p.timer, 0);
  const år = g.idag.slice(0, 4);
  const status = årsstatus(g);
  let realistiskeTimer = 0;
  for (const d of datoerIPeriode(g.idag, `${år}-12-31`)) {
    if (merkedag(d)) continue;
    const opptatt = (plan.get(d) ?? []).reduce((x, p) => x + p.timer, 0);
    realistiskeTimer += Math.max(0, Math.min(tilgjengeligeTimerPåDag(d, fravær) - opptatt, vanligPerDag - fakturerbartPlanlagt(d)));
  }
  const timerIÅr = tilgjengelig(datoerIPeriode(`${år}-01-01`, `${år}-12-31`));

  const måneder = [0, 1, 2].map((n): SamtaleMåned => {
    const første = new Date(Number(år), Number(g.idag.slice(5, 7)) - 1 + n, 1);
    const start = `${første.getFullYear()}-${String(første.getMonth() + 1).padStart(2, "0")}-01`;
    const datoer = datoerIPeriode(start > g.idag ? start : g.idag, leggTilDagerISO(start, new Date(første.getFullYear(), første.getMonth() + 1, 0).getDate() - 1));
    const timer = tilgjengelig(datoer);
    return {
      navn: `${MÅNEDER[første.getMonth()]} ${første.getFullYear()}`,
      arbeidsdager: datoer.filter((d) => tilgjengeligeTimerPåDag(d, fravær) > 0).length,
      timer: rund(timer),
      målTimer: rund(timer * g.mål),
      planlagtFakturerbart: rund(datoer.reduce((x, d) => x + fakturerbartPlanlagt(d), 0)),
    };
  });

  return {
    idag: g.idag,
    mål: g.mål,
    faktureringsgrad: snapshot.faktureringsgradYTD,
    hint: snapshot.hint,
    ...status,
    vanligPerDag,
    realistiskPrognose: timerIÅr > 0 ? status.årsprognose + realistiskeTimer / timerIÅr : 0,
    måneder,
    merkedager: datoerIPeriode(g.idag, sisteDag).flatMap((dato) => {
      const m = merkedag(dato);
      const ukedag = ukedagFor(dato);
      return m && ukedag !== "lørdag" && ukedag !== "søndag" ? [{ dato, ukenr: ukenummer(dato), ukedag, ...m }] : [];
    }),
    dager,
    prosjekter: mineProsjekter
      .map((p) => ({ id: p.id, navn: p.navn, fakturerbar: p.fakturerbar, timerSiste90: rund(timerPerProsjekt.get(p.id) ?? 0) }))
      .sort((a, b) => b.timerSiste90 - a.timerSiste90),
    ledigeProsjekter: ledigeProsjekter.flatMap((p) => (p.åpen ? [{ id: p.id, navn: p.navn, timerPerUke: p.åpen.timerPerUke, notat: p.åpen.notat }] : [])),
  };
}

/**
 * Regelbasert ukeforslag: så mange fakturerbare timer per dag som konsulenten
 * pleier å ha, på de to prosjektene hen har jobbet mest med. Resten av dagen
 * står ledig, og julaften og nyttårsaften holdes fri. Uten ønsket uke brukes
 * den første uka det er noe å legge til i.
 */
export function foreslåUkeplan(s: SamtaleGrunnlag, ønsketUke?: number): PlanLinje[] {
  const [første, andre] = s.prosjekter.filter((p) => p.fakturerbar);
  if (!første) return [];
  const fakturerbare = new Set(s.prosjekter.filter((p) => p.fakturerbar).map((p) => p.id));
  const uker = ønsketUke !== undefined ? [ønsketUke] : [...new Set(s.dager.map((d) => d.ukenr))];

  for (const ukenr of uker) {
    const dager = s.dager
      .filter((d) => d.ukenr === ukenr && !d.merkedag)
      .map((d) => {
        const alt = d.planlagt.filter((p) => fakturerbare.has(p.prosjektId)).reduce((x, p) => x + p.timer, 0);
        return { dato: d.dato, timer: halvtimerNed(Math.min(d.ledig, s.vanligPerDag - alt)) };
      })
      .filter((d) => d.timer > 0);
    if (dager.length === 0) continue;
    const totalt = dager.reduce((x, d) => x + d.timer, 0);
    let fordelt = 0;
    return dager.map((d) => {
      const prosjekt = andre && fordelt >= totalt * 0.6 ? andre : første;
      fordelt += d.timer;
      return { dato: d.dato, prosjektId: prosjekt.id, timer: d.timer };
    });
  }
  return [];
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
  /** Vis de ledige prosjektene som tips under svaret. */
  visProsjekter?: boolean;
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
const MULIG = "Hva er mulig å oppnå framover?";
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
  // «Hver dag» gjelder ikke julaften og nyttårsaften, med mindre det alt er planlagt noe der.
  const dager = uka.filter((d) => (nevnteDager.length > 0 ? nevnteDager.includes(d.ukedag) : !d.merkedag || d.planlagt.length > 0));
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

  if (/mulig|oppnå|fr[ae]mover|realistisk|rekker/.test(q)) return muligFramover(s);

  if (/strukturer|planlegg|\bfyll|\buke|\buka\b/.test(q)) {
    const ønsket = nevntUke(q, s);
    const plan = foreslåUkeplan(s, ønsket);
    if (plan.length === 0) {
      const hvor = ønsket ? `uke ${ønsket}` : "de neste ukene";
      const ledig = s.dager.filter((d) => ønsket === undefined || d.ukenr === ønsket).reduce((x, d) => x + d.ledig, 0);
      if (ledig > 0) {
        return {
          svar: `Du har alt planlagt omtrent så mye fakturerbart som du pleier i ${hvor}. Det er ${t(ledig)} timer ledig hvis du vil ha inn mer, for eksempel på et nytt prosjekt.${friTekst(s, ønsket)}`,
          plan,
          visProsjekter: true,
          oppfølging: [MULIG, HVORFOR],
        };
      }
      return {
        svar: `Jeg finner ingen ledig tid å fylle i ${hvor}. Vil du endre noe som alt er planlagt, kan du for eksempel skrive «5 timer hver dag» eller «hold fredag til internt».`,
        plan,
        oppfølging: [KORTERE, HVORFOR],
      };
    }
    const ukenr = s.dager.find((d) => d.dato === plan[0].dato)!.ukenr;
    const sum = plan.reduce((x, l) => x + l.timer, 0);
    const ledig = s.dager.filter((d) => d.ukenr === ukenr).reduce((x, d) => x + d.ledig, 0);
    const navn = [...new Set(plan.map((l) => s.prosjekter.find((p) => p.id === l.prosjektId)!.navn))];
    return {
      svar: `Du har ${t(ledig)} ledige timer i uke ${ukenr}. Du pleier å fakturere rundt ${t(s.vanligPerDag)} timer per dag, så jeg foreslår ${t(sum)} timer på ${navn.join(" og ")}.${friTekst(s, ukenr)}${ledig > sum && s.ledigeProsjekter.length > 0 ? " Vil du fylle mer, kan et av de ledige prosjektene være noe for deg." : ""}`,
      plan,
      visProsjekter: ledig > sum,
      oppfølging: [KORTERE, MULIG, HVORFOR],
    };
  }

  if (/hvorfor|hint|mål|bak|etterslep|ligger/.test(q)) {
    const status = `Du ligger på ${tall(s.faktureringsgrad * 100)} % mot et mål på ${tall(s.mål * 100, 0)} %. Med planen du har nå, ender året på ${tall(s.årsprognose * 100)} %.`;
    const videre =
      s.manglerIÅr <= 0
        ? "Da når du årsmålet."
        : s.kanNåMålet
          ? `Da mangler du ${t(s.manglerIÅr)} fakturerbare timer, og det er plass til dem før nyttår.`
          : `Da mangler du ${t(s.manglerIÅr)} fakturerbare timer, men det er bare plass til ${t(s.romIÅr)} til før nyttår. Målet kan altså ikke nås i år. Det høyeste som er mulig, er ${tall(s.maksprognose * 100)} %.`;
    return { svar: `${status} ${videre}`, plan: [], visProsjekter: !s.kanNåMålet, oppfølging: [MULIG, STRUKTUR] };
  }

  if (/prosjekt|ledig/.test(q)) {
    return {
      svar:
        s.ledigeProsjekter.length > 0
          ? "Disse prosjektene trenger folk nå. Blir du med, kan du planlegge timer på dem med en gang porteføljelederen har godtatt."
          : INGEN_LEDIGE,
      plan: [],
      visProsjekter: true,
      oppfølging: [MULIG, STRUKTUR],
    };
  }

  return {
    svar: "Jeg kan hjelpe deg med å strukturere uka, forklare hintet eller finne ledige prosjekter. Hva vil du begynne med?",
    plan: [],
    oppfølging: [STRUKTUR, MULIG, LEDIGE],
  };
}

const INGEN_LEDIGE = "Det er ingen nye ledige prosjekter for deg akkurat nå. Si gjerne fra til lederen din at du har ledig tid, så kan hen tenke på deg når noe dukker opp.";

/** Dagene i uka som er røde eller holdes fri, som en setning. */
function friTekst(s: SamtaleGrunnlag, ukenr?: number): string {
  const dager = s.merkedager.filter((m) => m.ukenr === ukenr);
  if (dager.length === 0) return "";
  const navn = dager.map((m) => `${m.ukedag} (${m.navn.toLowerCase()})`).join(" og ");
  return ` Jeg holder ${navn} fri.`;
}

/** Hva som er mulig før nyttår og i månedene etter, regnet ut av reglene. */
function muligFramover(s: SamtaleGrunnlag): Samtalesvar {
  const pst = (x: number) => `${tall(x * 100)} %`;
  const iÅr = s.kanNåMålet
    ? `Målet på ${tall(s.mål * 100, 0)} % kan fortsatt nås i år.`
    : `Det høyeste som er mulig, er ${pst(s.maksprognose)}, så målet på ${tall(s.mål * 100, 0)} % kan ikke nås i år.`;
  const år = s.idag.slice(0, 4);
  const neste = s.måneder[1];
  const nyttÅr = !neste.navn.endsWith(år);
  const framover = `${neste.navn[0].toUpperCase()}${neste.navn.slice(1)} har ${neste.arbeidsdager} arbeidsdager for deg, og ${tall(s.mål * 100, 0)} % av dem er ${t(neste.målTimer)} fakturerbare timer. Du har planlagt ${t(neste.planlagtFakturerbart)} så langt.`;
  return {
    svar: [
      `Med det vanlige tempoet ditt, rundt ${t(s.vanligPerDag)} fakturerbare timer per dag, ender året på ${pst(s.realistiskPrognose)}.`,
      iÅr,
      nyttÅr ? "Målet starter på nytt 1. januar, så det er der du kan gjøre størst forskjell." : "",
      framover,
      s.ledigeProsjekter.length > 0 ? "Et av de ledige prosjektene kan fylle mye av det." : INGEN_LEDIGE,
    ]
      .filter(Boolean)
      .join(" "),
    plan: [],
    visProsjekter: true,
    oppfølging: [STRUKTUR, HVORFOR],
  };
}

function ukedagFor(iso: string): string {
  return UKEDAGER[(new Date(`${iso}T00:00:00`).getDay() + 6) % 7];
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
