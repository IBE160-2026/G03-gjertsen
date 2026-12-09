// Tilbakeblikk og trendinnsikt (PRD §4.4, FR-10, FR-11). Rent regelbasert:
// hvert tall i tekstene regnes ut fra timeføringene. En språkmodell kan
// bare omformulere teksten, aldri lage tallene (brief, "AI-rolle (presisert)").

import { datoerIPeriode, fraværPerDag, tilgjengeligeTimerPåDag } from "./kapasitet";
import { førsteDagINesteMåned, leggTilDagerISO } from "./calendar";
import type { Project, TimeEntry } from "./types";

const MÅNEDER = ["januar", "februar", "mars", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "desember"];

export interface Månedsgrad {
  /** YYYY-MM */
  måned: string;
  fakturerbare: number;
  tilgjengelige: number;
  /** null når måneden ikke har tilgjengelige timer (f.eks. en hel måned ferie) — vises som hull. */
  grad: number | null;
  /** Inneværende måned, regnet fram til i dag. */
  ufullstendig: boolean;
}

/** Faktureringsgrad per måned fra januar til og med inneværende måned (FR-10). */
export function månedsgrader(føringer: TimeEntry[], idag: string): Månedsgrad[] {
  const år = idag.slice(0, 4);
  const fravær = fraværPerDag(føringer);
  const ut: Månedsgrad[] = [];
  for (let m = 1; m <= Number(idag.slice(5, 7)); m++) {
    const måned = `${år}-${String(m).padStart(2, "0")}`;
    const siste = leggTilDagerISO(førsteDagINesteMåned(måned), -1);
    const til = siste < idag ? siste : idag;
    const tilgjengelige = datoerIPeriode(`${måned}-01`, til).reduce((s, d) => s + tilgjengeligeTimerPåDag(d, fravær), 0);
    const fakturerbare = føringer
      .filter((e) => e.type === "fakturerbar" && e.dato >= `${måned}-01` && e.dato <= til)
      .reduce((s, e) => s + e.timer, 0);
    ut.push({ måned, fakturerbare, tilgjengelige, grad: tilgjengelige > 0 ? fakturerbare / tilgjengelige : null, ufullstendig: til < siste });
  }
  return ut;
}

export interface Periode {
  fra: string;
  til: string;
  grad: number;
  fakturerbare: number;
}

/**
 * Sammenhengende periode på minst to hele måneder med høyest (eller lavest)
 * faktureringsgrad (PRD Glossary: Strongest period). Ved likhet vinner den
 * lengste perioden.
 */
export function ekstremPeriode(måneder: Månedsgrad[], retning: "høyest" | "lavest", unntatt?: Periode): Periode | undefined {
  const hele = måneder.filter((m) => !m.ufullstendig);
  let best: Periode | undefined;
  for (let i = 0; i < hele.length; i++) {
    let fakt = 0;
    let tilgj = 0;
    for (let j = i; j < hele.length; j++) {
      fakt += hele[j].fakturerbare;
      tilgj += hele[j].tilgjengelige;
      if (j - i < 1 || tilgj === 0) continue;
      const p: Periode = { fra: hele[i].måned, til: hele[j].måned, grad: fakt / tilgj, fakturerbare: fakt };
      if (unntatt && p.fra <= unntatt.til && p.til >= unntatt.fra) continue;
      const bedre =
        !best ||
        (retning === "høyest" ? p.grad > best.grad + 1e-9 : p.grad < best.grad - 1e-9) ||
        (Math.abs(p.grad - best.grad) <= 1e-9 && antallMåneder(p) > antallMåneder(best));
      if (bedre) best = p;
    }
  }
  return best;
}

export interface Innsikt {
  tekst: string;
  /** For innsikt 3: prosjektene med timer. */
  prosjekter?: { navn: string; timer: number }[];
}

export const MIN_FORSKJELL_PP = 3;

/** Opptil tre trendinnsikter (FR-11). Ingen innsikt med færre enn tre hele måneder. */
export function trendinnsikt(føringer: TimeEntry[], idag: string, prosjekter: Map<string, Project>): Innsikt[] {
  const måneder = månedsgrader(føringer, idag);
  const hele = måneder.filter((m) => !m.ufullstendig && m.grad !== null);
  if (hele.length < 3) return [];
  const ut: Innsikt[] = [];

  const sterkest = ekstremPeriode(måneder, "høyest");
  const svakest = sterkest ? ekstremPeriode(måneder, "lavest", sterkest) : undefined;
  if (sterkest && svakest) {
    const diff = (sterkest.grad - svakest.grad) * 100;
    if (diff >= MIN_FORSKJELL_PP) {
      ut.push({
        tekst: `${periodeTekst(sterkest, true)} var faktureringsgraden din ${pp(diff)} prosentpoeng høyere enn ${periodeTekst(svakest, false)} (${prosent(sterkest.grad)} mot ${prosent(svakest.grad)}).`,
      });
    }
  }

  const siste3 = hele.slice(-3);
  const sum = (xs: Månedsgrad[], f: "fakturerbare" | "tilgjengelige") => xs.reduce((s, m) => s + m[f], 0);
  const gradSiste3 = sum(siste3, "fakturerbare") / sum(siste3, "tilgjengelige");
  const gradÅret = sum(hele, "fakturerbare") / sum(hele, "tilgjengelige");
  const diff2 = (gradSiste3 - gradÅret) * 100;
  if (Math.abs(diff2) >= MIN_FORSKJELL_PP) {
    ut.push({
      tekst: `De siste tre hele månedene (${MÅNEDER[mnd(siste3[0].måned)]}–${MÅNEDER[mnd(siste3[2].måned)]}) var faktureringsgraden din ${pp(Math.abs(diff2))} prosentpoeng ${diff2 > 0 ? "høyere" : "lavere"} enn snittet for året (${prosent(gradSiste3)} mot ${prosent(gradÅret)}).`,
    });
  }

  if (sterkest) {
    const perProsjekt = new Map<string, number>();
    const fra = `${sterkest.fra}-01`;
    const til = leggTilDagerISO(førsteDagINesteMåned(sterkest.til), -1);
    for (const e of føringer) {
      if (e.type === "fakturerbar" && e.prosjektId && e.dato >= fra && e.dato <= til) {
        perProsjekt.set(e.prosjektId, (perProsjekt.get(e.prosjektId) ?? 0) + e.timer);
      }
    }
    const topp = [...perProsjekt.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
    if (topp.length > 0) {
      ut.push({
        tekst: `I din sterkeste periode (${periodeTekst(sterkest, false).replace(/^fra /, "")}, ${prosent(sterkest.grad)}) jobbet du mest med:`,
        prosjekter: topp.map(([id, timer]) => ({ navn: prosjekter.get(id)?.navn ?? id, timer })),
      });
    }
  }
  return ut;
}

function mnd(måned: string): number {
  return Number(måned.slice(5, 7)) - 1;
}
function antallMåneder(p: Periode): number {
  return (Number(p.til.slice(0, 4)) - Number(p.fra.slice(0, 4))) * 12 + mnd(p.til) - mnd(p.fra) + 1;
}
function periodeTekst(p: Periode, stor: boolean): string {
  const t = `fra ${MÅNEDER[mnd(p.fra)]} til ${MÅNEDER[mnd(p.til)]}`;
  return stor ? t[0].toUpperCase() + t.slice(1) : t;
}
function pp(x: number): string {
  return x.toLocaleString("nb-NO", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
}
function prosent(x: number): string {
  return `${(x * 100).toLocaleString("nb-NO", { maximumFractionDigits: 1, minimumFractionDigits: 1 })} %`;
}
