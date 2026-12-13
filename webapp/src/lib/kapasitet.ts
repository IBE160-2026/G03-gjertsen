// Kapasitet per dag og uke: tilgjengelige timer, førte og planlagte timer,
// uplanlagt kapasitet og ufakturert tid. Rene funksjoner uten datalag, slik
// at reglene kan testes direkte (tests/kapasitet.test.ts).
// Begrepene følger PRD §3 Glossary.

import {
  STANDARD_ARBEIDSDAG_TIMER,
  erVirkedag,
  leggTilDagerISO,
  norskeHelligdager,
} from "./calendar";
import type { PlanBlokk, Project, TimeEntry } from "./types";

function datoFraISO(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

const helligdagCache = new Map<number, Set<string>>();
function erHelligdag(iso: string): boolean {
  const år = Number(iso.slice(0, 4));
  if (!helligdagCache.has(år)) helligdagCache.set(år, norskeHelligdager(år));
  return helligdagCache.get(år)!.has(iso);
}

/** Arbeidsdag = mandag–fredag som ikke er helligdag. */
export function erArbeidsdag(iso: string): boolean {
  return erVirkedag(datoFraISO(iso)) && !erHelligdag(iso);
}

/** Mandagen i uka datoen ligger i (ISO-uke: mandag–søndag). */
export function mandagIUke(iso: string): string {
  const ukedag = (datoFraISO(iso).getDay() + 6) % 7; // 0 = mandag
  return leggTilDagerISO(iso, -ukedag);
}

/** ISO-ukenummer (uke 1 er uka med årets første torsdag). */
export function ukenummer(iso: string): number {
  const torsdag = datoFraISO(leggTilDagerISO(mandagIUke(iso), 3));
  const årStart = new Date(torsdag.getFullYear(), 0, 1);
  // Avrund dagene: når sommertiden slutter er ett døgn 25 timer, og en ren
  // divisjon gir da 293,96 dager i stedet for 294 — og feil uke.
  const dager = Math.round((torsdag.getTime() - årStart.getTime()) / 86_400_000);
  return Math.floor(dager / 7) + 1;
}

/** Alle datoer i [fra, til], begge inklusive. */
export function datoerIPeriode(fra: string, til: string): string[] {
  const ut: string[] = [];
  for (let d = fra; d <= til; d = leggTilDagerISO(d, 1)) ut.push(d);
  return ut;
}

/** Fravær (ferie/sykdom) per dato. */
export function fraværPerDag(føringer: TimeEntry[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const e of føringer) {
    if (e.type === "ferie" || e.type === "sykdom") m.set(e.dato, (m.get(e.dato) ?? 0) + e.timer);
  }
  return m;
}

/** Tilgjengelige timer en dag: 7,5 t på arbeidsdager, minus registrert fravær. */
export function tilgjengeligeTimerPåDag(iso: string, fravær: Map<string, number>): number {
  if (!erArbeidsdag(iso)) return 0;
  return Math.max(0, STANDARD_ARBEIDSDAG_TIMER - (fravær.get(iso) ?? 0));
}

export interface PlanlagtPåDag {
  prosjektId: string;
  timer: number;
  blokkId: string;
}

/**
 * Fordeler planblokker på enkeltdager fra og med `fra`. En dagsblokk ligger
 * på sin dag. En ukeblokk fordeles jevnt på ukas arbeidsdager som ikke er
 * passert (fra og med `fra`) — planlegger man 22,5 t på inneværende uke en
 * onsdag, fordeles timene på onsdag–fredag.
 */
export function fordelPlanblokker(
  blokker: PlanBlokk[],
  fra: string,
  fravær: Map<string, number>,
): Map<string, PlanlagtPåDag[]> {
  const perDag = new Map<string, PlanlagtPåDag[]>();
  const legg = (dato: string, p: PlanlagtPåDag) => {
    if (!perDag.has(dato)) perDag.set(dato, []);
    perDag.get(dato)!.push(p);
  };

  for (const b of blokker) {
    if (b.omfang === "dag") {
      if (b.dato >= fra) legg(b.dato, { prosjektId: b.prosjektId, timer: b.timer, blokkId: b.id });
      continue;
    }
    const søndag = leggTilDagerISO(b.dato, 6);
    if (søndag < fra) continue;
    const dager = datoerIPeriode(b.dato > fra ? b.dato : fra, søndag).filter(
      (d) => tilgjengeligeTimerPåDag(d, fravær) > 0,
    );
    if (dager.length === 0) continue;
    const perDagTimer = b.timer / dager.length;
    for (const d of dager) legg(d, { prosjektId: b.prosjektId, timer: perDagTimer, blokkId: b.id });
  }
  return perDag;
}

export interface Ukestatus {
  mandag: string;
  ukenr: number;
  /** "fortid" = hele uka er før i dag, "nå" = uka inneholder i dag, "framtid" ellers. */
  tid: "fortid" | "nå" | "framtid";
  tilgjengelige: number;
  /** Mål × tilgjengelige timer (PRD Glossary: Weekly target hours). */
  ukemål: number;
  fakturerbareFørt: number;
  /** Fra og med i dag: tilgjengelige timer i resten av uka. */
  tilgjengeligeFramover: number;
  planlagtFramover: number;
  planlagtFakturerbartFramover: number;
  /** Fortid: ukemål minus fakturerbare timer, når positivt (PRD Glossary: Unbilled time). */
  ufakturert: number;
  /** Nå/framtid: tilgjengelige timer framover som ikke er dekket av planblokker. */
  uplanlagt: number;
}

export interface KapasitetGrunnlag {
  føringer: TimeEntry[];
  blokker: PlanBlokk[];
  prosjekter: Map<string, Project>;
  mål: number;
  /** "I dag". Dager før dette er fortid. */
  idag: string;
}

/** Ukestatus for `antall` uker fra og med uka som inneholder `fraDato`. */
export function ukeoversikt(g: KapasitetGrunnlag, fraDato: string, antall: number): Ukestatus[] {
  const fravær = fraværPerDag(g.føringer);
  const planPerDag = fordelPlanblokker(g.blokker, g.idag, fravær);
  const fakturerbartPerDag = new Map<string, number>();
  for (const e of g.føringer) {
    if (e.type === "fakturerbar") fakturerbartPerDag.set(e.dato, (fakturerbartPerDag.get(e.dato) ?? 0) + e.timer);
  }

  const uker: Ukestatus[] = [];
  let mandag = mandagIUke(fraDato);
  for (let i = 0; i < antall; i++, mandag = leggTilDagerISO(mandag, 7)) {
    const søndag = leggTilDagerISO(mandag, 6);
    const tid = søndag < g.idag ? "fortid" : mandag > g.idag ? "framtid" : "nå";
    let tilgjengelige = 0;
    let fakturerbareFørt = 0;
    let tilgjengeligeFramover = 0;
    let planlagtFramover = 0;
    let planlagtFakturerbartFramover = 0;

    for (const d of datoerIPeriode(mandag, søndag)) {
      const tilgj = tilgjengeligeTimerPåDag(d, fravær);
      tilgjengelige += tilgj;
      fakturerbareFørt += fakturerbartPerDag.get(d) ?? 0;
      if (d >= g.idag) {
        tilgjengeligeFramover += tilgj;
        for (const p of planPerDag.get(d) ?? []) {
          planlagtFramover += p.timer;
          if (g.prosjekter.get(p.prosjektId)?.fakturerbar) planlagtFakturerbartFramover += p.timer;
        }
      }
    }

    const ukemål = g.mål * tilgjengelige;
    uker.push({
      mandag,
      ukenr: ukenummer(mandag),
      tid,
      tilgjengelige,
      ukemål,
      fakturerbareFørt,
      tilgjengeligeFramover,
      planlagtFramover,
      planlagtFakturerbartFramover,
      ufakturert: tid === "fortid" ? rund(Math.max(0, ukemål - fakturerbareFørt)) : 0,
      uplanlagt: tid === "fortid" ? 0 : rund(Math.max(0, tilgjengeligeFramover - planlagtFramover)),
    });
  }
  return uker;
}

/**
 * Projisert faktureringsgrad ved utgangen av perioden fram til `til`
 * (PRD Glossary: Projected utilization): førte fakturerbare timer før i dag
 * pluss planlagte fakturerbare timer fra i dag, delt på tilgjengelige timer
 * fra 1. januar til `til`. Året er året `til` ligger i — målet er årlig, så
 * en måned neste år regnes fra 1. januar neste år, ikke fra i år.
 */
export function projisertFaktureringsgrad(g: KapasitetGrunnlag, til: string): number {
  const årStart = `${til.slice(0, 4)}-01-01`;
  const fravær = fraværPerDag(g.føringer);
  const planPerDag = fordelPlanblokker(g.blokker, g.idag, fravær);

  let tilgjengelige = 0;
  for (const d of datoerIPeriode(årStart, til)) tilgjengelige += tilgjengeligeTimerPåDag(d, fravær);

  let fakturerbart = 0;
  for (const e of g.føringer) {
    if (e.type === "fakturerbar" && e.dato >= årStart && e.dato < g.idag) fakturerbart += e.timer;
  }
  for (const [d, planer] of planPerDag) {
    if (d > til || d < årStart) continue;
    for (const p of planer) if (g.prosjekter.get(p.prosjektId)?.fakturerbar) fakturerbart += p.timer;
  }
  return tilgjengelige > 0 ? fakturerbart / tilgjengelige : 0;
}

/**
 * Mandagen i første uke det går an å planlegge i. Er arbeidsdagene i
 * inneværende uke over (f.eks. en søndag), er det neste uke med arbeidstid.
 */
export function førstePlanuke(g: KapasitetGrunnlag): string {
  const uker = ukeoversikt(g, g.idag, 6);
  return (uker.find((u) => u.tilgjengeligeFramover > 0) ?? uker[0]).mandag;
}

export interface Årsstatus {
  /** Faktureringsgraden ved årets slutt hvis dagens plan følges. */
  årsprognose: number;
  /** Fakturerbare timer som mangler på årsmålet når dagens plan er regnet med. */
  manglerIÅr: number;
  /** Hvor mange flere fakturerbare timer det er plass til før nyttår. */
  romIÅr: number;
  /** Årsmålet kan fortsatt nås hvis det er plass til timene som mangler. */
  kanNåMålet: boolean;
  /** Det høyeste som er mulig ved nyttår, hvis all ledig tid faktureres. */
  maksprognose: number;
}

/** Om årsmålet kan nås før nyttår. Brukes av både hintet og samtalen (FR-2, FR-27). */
export function årsstatus(g: KapasitetGrunnlag): Årsstatus {
  const år = g.idag.slice(0, 4);
  const fravær = fraværPerDag(g.føringer);
  const sum = (fra: string) => datoerIPeriode(fra, `${år}-12-31`).reduce((s, d) => s + tilgjengeligeTimerPåDag(d, fravær), 0);
  const rund = (x: number) => Math.round(Math.max(0, x) * 10) / 10;

  const årsprognose = projisertFaktureringsgrad(g, `${år}-12-31`);
  const helÅret = sum(`${år}-01-01`);
  const manglerIÅr = rund((g.mål - årsprognose) * helÅret);
  const romIÅr = rund(sum(g.idag) - planlagtIPeriode(g, g.idag, `${år}-12-31`).fakturerbart);
  return { årsprognose, manglerIÅr, romIÅr, kanNåMålet: manglerIÅr <= romIÅr, maksprognose: helÅret > 0 ? årsprognose + romIÅr / helÅret : 0 };
}

/** Planlagte timer i [fra, til], fordelt på prosjekt. */
export function planlagtIPeriode(
  g: KapasitetGrunnlag,
  fra: string,
  til: string,
): { fakturerbart: number; perProsjekt: Map<string, number> } {
  // Fordel alltid fra i dag og filtrer etterpå: en ukeblokk som krysser
  // periodens start skal bare telle med dagene som ligger i perioden.
  const planPerDag = fordelPlanblokker(g.blokker, g.idag, fraværPerDag(g.føringer));
  const perProsjekt = new Map<string, number>();
  let fakturerbart = 0;
  for (const [d, planer] of planPerDag) {
    if (d < fra || d > til) continue;
    for (const p of planer) {
      perProsjekt.set(p.prosjektId, (perProsjekt.get(p.prosjektId) ?? 0) + p.timer);
      if (g.prosjekter.get(p.prosjektId)?.fakturerbar) fakturerbart += p.timer;
    }
  }
  return { fakturerbart, perProsjekt };
}

function rund(t: number): number {
  return Math.round(t * 100) / 100;
}
