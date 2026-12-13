import { describe, expect, it } from "vitest";
import {
  erArbeidsdag,
  fordelPlanblokker,
  mandagIUke,
  planlagtIPeriode,
  projisertFaktureringsgrad,
  ukenummer,
  ukeoversikt,
  førstePlanuke,
  type KapasitetGrunnlag,
} from "../src/lib/kapasitet";
import { kommendePeriode } from "../src/lib/domain";
import type { PlanBlokk, Project, TimeEntry } from "../src/lib/types";

const PROSJEKTER = new Map<string, Project>([
  ["p1", { id: "p1", navn: "Kunde", kunde: "K", fakturerbar: true, portefoljeId: "pf-1" }],
  ["p8", { id: "p8", navn: "Internt", kunde: "—", fakturerbar: false, portefoljeId: null }],
]);

let nr = 0;
const blokk = (b: Omit<PlanBlokk, "id" | "konsulentId">): PlanBlokk => ({ id: `pb${++nr}`, konsulentId: "k1", ...b });
const føring = (dato: string, timer: number, type: TimeEntry["type"] = "fakturerbar"): TimeEntry => ({
  id: `e${++nr}`,
  konsulentId: "k1",
  dato,
  prosjektId: type === "fakturerbar" ? "p1" : null,
  timer,
  type,
});

function grunnlag(over: Partial<KapasitetGrunnlag> = {}): KapasitetGrunnlag {
  return { føringer: [], blokker: [], prosjekter: PROSJEKTER, mål: 0.8, idag: "2026-11-04", ...over };
}

describe("kalenderhjelpere", () => {
  it("finner mandagen og ISO-ukenummeret", () => {
    expect(mandagIUke("2026-11-04")).toBe("2026-11-02"); // onsdag -> mandag
    expect(mandagIUke("2026-11-08")).toBe("2026-11-02"); // søndag hører til uka før
    expect(ukenummer("2026-11-02")).toBe(45);
    expect(ukenummer("2026-01-01")).toBe(1); // torsdag 1. jan 2026 -> uke 1
  });

  it("helg og helligdager er ikke arbeidsdager", () => {
    expect(erArbeidsdag("2026-11-02")).toBe(true);
    expect(erArbeidsdag("2026-11-07")).toBe(false); // lørdag
    expect(erArbeidsdag("2026-12-25")).toBe(false); // 1. juledag
  });
});

describe("fordelPlanblokker", () => {
  it("fordeler en ukeblokk jevnt på ukas gjenstående arbeidsdager", () => {
    // Onsdag 4. nov: 22,5 t på uka -> onsdag, torsdag, fredag à 7,5 t.
    const perDag = fordelPlanblokker([blokk({ prosjektId: "p1", omfang: "uke", dato: "2026-11-02", timer: 22.5 })], "2026-11-04", new Map());
    expect([...perDag.keys()].sort()).toEqual(["2026-11-04", "2026-11-05", "2026-11-06"]);
    expect(perDag.get("2026-11-05")![0].timer).toBe(7.5);
  });

  it("hopper over helligdager og dager med fullt fravær", () => {
    const fravær = new Map([["2026-12-21", 7.5]]);
    // Uka 21.–25. des: mandag fravær, fredag 1. juledag -> tirsdag–torsdag.
    const perDag = fordelPlanblokker([blokk({ prosjektId: "p1", omfang: "uke", dato: "2026-12-21", timer: 15 })], "2026-11-01", fravær);
    expect([...perDag.keys()].sort()).toEqual(["2026-12-22", "2026-12-23", "2026-12-24"]);
  });

  it("ignorerer blokker som ligger før i dag", () => {
    const perDag = fordelPlanblokker([blokk({ prosjektId: "p1", omfang: "dag", dato: "2026-11-03", timer: 3 })], "2026-11-04", new Map());
    expect(perDag.size).toBe(0);
  });
});

describe("ukeoversikt", () => {
  it("framtidig uke uten plan er helt uplanlagt; fullt planlagt uke har 0 ledig", () => {
    const g = grunnlag({ blokker: [blokk({ prosjektId: "p1", omfang: "uke", dato: "2026-11-09", timer: 37.5 })] });
    const [, uke46, uke47] = ukeoversikt(g, "2026-11-02", 3);
    expect(uke46).toMatchObject({ ukenr: 46, tid: "framtid", uplanlagt: 0, planlagtFakturerbartFramover: 37.5 });
    expect(uke47).toMatchObject({ ukenr: 47, uplanlagt: 37.5 });
  });

  it("internt planlagt arbeid fjerner også uplanlagt kapasitet, men teller ikke som fakturerbart", () => {
    const g = grunnlag({ blokker: [blokk({ prosjektId: "p8", omfang: "uke", dato: "2026-11-09", timer: 37.5 })] });
    const [uke] = ukeoversikt(g, "2026-11-09", 1);
    expect(uke.uplanlagt).toBe(0);
    expect(uke.planlagtFakturerbartFramover).toBe(0);
  });

  it("ufakturert tid i fortiden er ukemål minus fakturerte timer — null for en konsulent på mål", () => {
    // Uke 44 (26.–30. okt) med 5 × 6 t fakturert = 30 t = nøyaktig 80 % av 37,5.
    const påMål = grunnlag({ føringer: ["26", "27", "28", "29", "30"].map((d) => føring(`2026-10-${d}`, 6)) });
    expect(ukeoversikt(påMål, "2026-10-26", 1)[0]).toMatchObject({ tid: "fortid", ukemål: 30, ufakturert: 0 });

    const under = grunnlag({ føringer: ["26", "27"].map((d) => føring(`2026-10-${d}`, 6)) });
    expect(ukeoversikt(under, "2026-10-26", 1)[0].ufakturert).toBe(18);
  });

  it("inneværende uke regner bare dagene fra og med i dag som framover", () => {
    const [uke] = ukeoversikt(grunnlag(), "2026-11-04", 1);
    expect(uke).toMatchObject({ tid: "nå", tilgjengelige: 37.5, tilgjengeligeFramover: 22.5, uplanlagt: 22.5 });
  });
});

describe("førstePlanuke", () => {
  it("er inneværende uke så lenge det er arbeidstid igjen i den", () => {
    expect(førstePlanuke(grunnlag({ idag: "2026-12-07" }))).toBe("2026-12-07");
    expect(førstePlanuke(grunnlag({ idag: "2026-12-11" }))).toBe("2026-12-07");
  });
  it("er neste uke i helga", () => {
    expect(førstePlanuke(grunnlag({ idag: "2026-12-12" }))).toBe("2026-12-14");
    expect(førstePlanuke(grunnlag({ idag: "2026-12-13" }))).toBe("2026-12-14");
  });
});

describe("projisertFaktureringsgrad og planlagtIPeriode", () => {
  it("regner førte timer før i dag + planlagte fakturerbare timer fra i dag", () => {
    // 2. og 3. nov ført 7,5 t hver; plan 22,5 t resten av uka. Fra 1. jan til 6. nov.
    const g = grunnlag({
      idag: "2026-11-04",
      føringer: [føring("2026-11-02", 7.5), føring("2026-11-03", 7.5)],
      blokker: [blokk({ prosjektId: "p1", omfang: "uke", dato: "2026-11-02", timer: 22.5 })],
    });
    const grad = projisertFaktureringsgrad(g, "2026-11-06");
    expect(grad).toBeGreaterThan(0);
    // Telleren er 7,5 + 7,5 + 22,5 = 37,5 t.
    const tilgjengelige = 37.5 / grad;
    expect(Math.round(tilgjengelige * 2) / 2).toBe(tilgjengelige);
  });

  it("en ukeblokk som krysser månedsskiftet teller bare dagene i perioden", () => {
    // Uka 30. nov–4. des: 37,5 t, idag 2026-11-02. November-delen er bare mandag 30.
    const g = grunnlag({ idag: "2026-11-02", blokker: [blokk({ prosjektId: "p1", omfang: "uke", dato: "2026-11-30", timer: 37.5 })] });
    expect(planlagtIPeriode(g, "2026-11-01", "2026-11-30").fakturerbart).toBe(7.5);
    expect(planlagtIPeriode(g, "2026-12-01", "2026-12-31").fakturerbart).toBe(30);
  });
});

describe("projisertFaktureringsgrad over årsskiftet", () => {
  it("en måned neste år regnes fra 1. januar neste år", () => {
    // I dag 9. des 2026, full plan for uka 4.–8. jan 2027 -> januar 2027 sett alene.
    const g = grunnlag({
      idag: "2026-12-09",
      føringer: [føring("2026-12-08", 7.5)],
      blokker: [blokk({ prosjektId: "p1", omfang: "uke", dato: "2027-01-04", timer: 37.5 })],
    });
    // Januar 2027 har 20 arbeidsdager (1. jan er helligdag) = 150 t; 37,5 planlagt.
    expect(projisertFaktureringsgrad(g, "2027-01-31")).toBeCloseTo(37.5 / 150, 5);
  });
});

describe("kommendePeriode (PRD §5 punkt 2)", () => {
  it("er neste kalendermåned", () => {
    expect(kommendePeriode("2026-10-29")).toEqual({ fra: "2026-11-01", til: "2026-11-30", navn: "november" });
  });

  it("er resten av desember i desember — aldri januar neste år", () => {
    expect(kommendePeriode("2026-12-09")).toEqual({ fra: "2026-12-10", til: "2026-12-31", navn: "resten av desember" });
  });
});

describe("ukenummer rundt sommertidens slutt", () => {
  it("gir hver uke i oktober/november sitt eget nummer (ingen dobbelt uke 42)", () => {
    const mandager = ["2026-10-12", "2026-10-19", "2026-10-26", "2026-11-02"];
    expect(mandager.map(ukenummer)).toEqual([42, 43, 44, 45]);
  });
});
