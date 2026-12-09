import { describe, expect, it } from "vitest";
import { ekstremPeriode, månedsgrader, trendinnsikt } from "../src/lib/innsikt";
import { datoerIPeriode, erArbeidsdag } from "../src/lib/kapasitet";
import type { Project, TimeEntry } from "../src/lib/types";

const PROSJEKTER = new Map<string, Project>([
  ["pA", { id: "pA", navn: "Alfa", kunde: "A", fakturerbar: true, portefoljeId: null }],
  ["pB", { id: "pB", navn: "Beta", kunde: "B", fakturerbar: true, portefoljeId: null }],
]);

/** Fører `timerPerDag` fakturerbart på hver arbeidsdag i måneden. */
function måned(m: string, timerPerDag: number, prosjektId = "pA"): TimeEntry[] {
  const [år, mnd] = m.split("-").map(Number);
  const siste = new Date(år, mnd, 0).getDate();
  return datoerIPeriode(`${m}-01`, `${m}-${String(siste).padStart(2, "0")}`)
    .filter(erArbeidsdag)
    .map((dato, i) => ({ id: `${m}-${i}`, konsulentId: "k1", dato, prosjektId, timer: timerPerDag, type: "fakturerbar" as const }));
}

describe("månedsgrader (FR-10)", () => {
  it("gir grad per måned, og inneværende måned er merket ufullstendig og regnet til i dag", () => {
    const grader = månedsgrader([...måned("2026-01", 6), ...måned("2026-02", 7.5)], "2026-02-10");
    expect(grader).toHaveLength(2);
    expect(grader[0]).toMatchObject({ måned: "2026-01", ufullstendig: false });
    expect(grader[0].grad).toBeCloseTo(0.8, 5);
    expect(grader[1]).toMatchObject({ måned: "2026-02", ufullstendig: true });
    expect(grader[1].grad).toBeCloseTo(1, 5);
  });

  it("en måned med fullt fravær er et hull (null), ikke 0 %", () => {
    const ferie = måned("2026-07", 7.5).map((e) => ({ ...e, type: "ferie" as const, prosjektId: null }));
    const grader = månedsgrader(ferie, "2026-08-01");
    expect(grader.find((g) => g.måned === "2026-07")!.grad).toBeNull();
  });
});

describe("ekstremPeriode", () => {
  it("finner sammenhengende periode på minst to hele måneder med høyest grad", () => {
    const f = [...måned("2026-01", 5), ...måned("2026-02", 7), ...måned("2026-03", 7), ...måned("2026-04", 5)];
    const p = ekstremPeriode(månedsgrader(f, "2026-05-15"), "høyest")!;
    expect(p).toMatchObject({ fra: "2026-02", til: "2026-03" });
  });
});

describe("trendinnsikt (FR-11)", () => {
  it("gir ingen innsikt med færre enn tre hele måneder", () => {
    expect(trendinnsikt([...måned("2026-01", 6), ...måned("2026-02", 7)], "2026-03-10", PROSJEKTER)).toEqual([]);
  });

  it("sammenligner sterkeste og svakeste periode, og tallene i teksten stemmer med dataene", () => {
    const f = [...måned("2026-01", 4.5), ...måned("2026-02", 4.5), ...måned("2026-03", 7.5, "pB"), ...måned("2026-04", 7.5, "pB")];
    const innsikt = trendinnsikt(f, "2026-05-04", PROSJEKTER);
    // 7,5/7,5 = 100 % mot 4,5/7,5 = 60 % -> 40 prosentpoeng.
    expect(innsikt[0].tekst).toContain("Fra mars til april");
    expect(innsikt[0].tekst).toContain("40,0 prosentpoeng høyere enn fra januar til februar");
    const prosjektInnsikt = innsikt.find((i) => i.prosjekter)!;
    expect(prosjektInnsikt.prosjekter![0].navn).toBe("Beta");
  });

  it("viser ikke sammenligninger når forskjellen er under 3 prosentpoeng", () => {
    const f = ["01", "02", "03", "04"].flatMap((m) => måned(`2026-${m}`, 6));
    const innsikt = trendinnsikt(f, "2026-05-04", PROSJEKTER);
    expect(innsikt.every((i) => i.prosjekter)).toBe(true); // bare prosjektlista
  });
});
