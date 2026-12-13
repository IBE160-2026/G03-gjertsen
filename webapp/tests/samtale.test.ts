// Samtalen om uka (PRD FR-27): planforslag kontrolleres av reglene, og
// språkmodellen kan aldri planlegge mer enn det er plass til.
import { describe, expect, it, vi } from "vitest";
import type { KapasitetGrunnlag } from "../src/lib/kapasitet";
import { blokkVersjon, foreslåUkeplan, kontrollerPlan, lagSamtaleGrunnlag, prognoseMedPlan, regelsvar, ukasBlokker } from "../src/lib/samtale";
import { grunnlagSomTekst, harUkjenteTall, spørSpråkmodell } from "../src/lib/samtaleLlm";
import type { PlanBlokk, Project, TimeEntry } from "../src/lib/types";

const prosjekt = (id: string, navn: string, fakturerbar = true): Project => ({ id, navn, kunde: "K", fakturerbar, portefoljeId: null });
const A = prosjekt("p1", "Alfa");
const B = prosjekt("p2", "Beta");
const I = prosjekt("p8", "Internt", false);
const ÅPENT: Project = { ...prosjekt("p9", "Gamma"), åpen: { timerPerUke: 15, åpnet: "2026-10-01" } };

const føring = (dato: string, prosjektId: string, timer: number): TimeEntry => ({ id: dato + prosjektId, konsulentId: "k1", dato, prosjektId, timer, type: "fakturerbar" });

// Mandag 2. november 2026 er «i dag». Onsdag er fullt planlagt, torsdag har 3 t.
function grunnlag(over: Partial<KapasitetGrunnlag> = {}) {
  const blokker: PlanBlokk[] = [
    { id: "b1", konsulentId: "k1", prosjektId: "p1", omfang: "dag", dato: "2026-11-04", timer: 7.5 },
    { id: "b2", konsulentId: "k1", prosjektId: "p8", omfang: "dag", dato: "2026-11-05", timer: 3 },
  ];
  const g: KapasitetGrunnlag = {
    føringer: [føring("2026-10-20", "p1", 7.5), føring("2026-10-21", "p1", 7.5), føring("2026-10-22", "p2", 7.5)],
    blokker,
    prosjekter: new Map([A, B, I, ÅPENT].map((p) => [p.id, p])),
    mål: 0.8,
    idag: "2026-11-02",
    ...over,
  };
  // Testdataene har få føringer, så «vanlig tempo» settes til full dag.
  const s = { ...lagSamtaleGrunnlag(g, { hint: "Du ligger bak.", faktureringsgradYTD: 0.5 }, [A, B, I], [ÅPENT]), vanligPerDag: 7.5 };
  return { g, s };
}

describe("lagSamtaleGrunnlag", () => {
  it("regner ledig tid per dag og hopper over helg", () => {
    const { s } = grunnlag();
    expect(s.dager.slice(0, 5).map((d) => d.ledig)).toEqual([7.5, 7.5, 0, 4.5, 7.5]);
    expect(s.dager.some((d) => d.ukedag === "lørdag")).toBe(false);
    expect(s.dager).toHaveLength(20);
  });

  it("sier fra når årsmålet ikke kan nås", () => {
    const { s } = grunnlag();
    expect(s.kanNåMålet).toBe(false);
    expect(grunnlagSomTekst(s)).toContain("kan IKKE nås");
    expect(regelsvar("Hvorfor får jeg dette hintet?", s).svar).toContain("ikke nås i år");
  });
});

describe("foreslåUkeplan", () => {
  it("fyller nøyaktig den ledige tiden med de mest brukte fakturerbare prosjektene", () => {
    const { s } = grunnlag();
    const plan = foreslåUkeplan(s);
    expect(plan.map((l) => [l.dato, l.prosjektId, l.timer])).toEqual([
      ["2026-11-02", "p1", 7.5],
      ["2026-11-03", "p1", 7.5],
      ["2026-11-05", "p1", 4.5],
      ["2026-11-06", "p2", 7.5],
    ]);
    expect(kontrollerPlan(plan, s)).toEqual({ linjer: plan, endret: false });
  });

  it("øker årsprognosen", () => {
    const { g, s } = grunnlag();
    expect(prognoseMedPlan(g, foreslåUkeplan(s))).toBeGreaterThan(s.årsprognose);
  });

  it("kan planlegge uka konsulenten nevner", () => {
    const { s } = grunnlag();
    const r = regelsvar("Strukturer uke 46", s);
    expect(r.plan).toHaveLength(5);
    expect(r.plan[0].dato).toBe("2026-11-09");
  });
});

describe("realistiske forslag", () => {
  it("foreslår det konsulenten pleier å fakturere, ikke fulle dager", () => {
    const { s } = grunnlag();
    expect(foreslåUkeplan({ ...s, vanligPerDag: 4.5 }).map((l) => l.timer)).toEqual([4.5, 4.5, 4.5, 4.5]);
  });

  it("regner vanlig tempo fra de siste 90 dagene", () => {
    const { g } = grunnlag();
    // 4 fakturerbare timer hver dag i september og oktober, ingenting i august.
    const føringer = Array.from({ length: 90 }, (_, i) => new Date(2026, 7, 4 + i, 12))
      .filter((d) => d.getDay() % 6 !== 0)
      .map((d) => føring(d.toISOString().slice(0, 10), "p1", 4));
    const s = lagSamtaleGrunnlag({ ...g, føringer }, { hint: "", faktureringsgradYTD: 0.5 }, [A], []);
    expect(s.vanligPerDag).toBe(4);
    expect(s.realistiskPrognose).toBeGreaterThan(s.årsprognose);
    expect(s.realistiskPrognose).toBeLessThan(s.maksprognose);
  });

  it("holder julaften fri og nevner røde dager", () => {
    const { s } = grunnlag({ idag: "2026-12-21", blokker: [] });
    const r = regelsvar("Kan du foreslå en plan for uke 52?", s);
    expect(r.plan.map((l) => l.dato)).toEqual(["2026-12-21", "2026-12-22", "2026-12-23"]);
    expect(r.svar).toContain("torsdag (julaften) og fredag (1. juledag)");
    expect(regelsvar("2 timer hver dag i uke 52", s).plan).toHaveLength(3);
    expect(regelsvar("2 timer på torsdag i uke 52", s).plan).toEqual([{ dato: "2026-12-24", prosjektId: "p1", timer: 2 }]);
  });

  it("forteller hva som er mulig, også etter nyttår, og tipser om ledige prosjekter", () => {
    const { s } = grunnlag({ idag: "2026-12-14", blokker: [] });
    // Januar 2027: 20 arbeidsdager (1. januar er rød) = 150 t, og 80 % er 120 t.
    expect(s.måneder[1]).toEqual({ navn: "januar 2027", arbeidsdager: 20, timer: 150, målTimer: 120, planlagtFakturerbart: 0 });
    const r = regelsvar("Hva er mulig å oppnå framover?", s);
    expect(r.svar).toContain("120 fakturerbare timer");
    expect(r.visProsjekter).toBe(true);
  });
});

describe("kontrollerPlan", () => {
  const { s } = grunnlag();
  it("korter ned det det ikke er plass til, også over flere linjer samme dag", () => {
    const r = kontrollerPlan([{ dato: "2026-11-05", prosjektId: "p1", timer: 3 }, { dato: "2026-11-05", prosjektId: "p2", timer: 3 }], s);
    expect(r).toEqual({ endret: true, linjer: [{ dato: "2026-11-05", prosjektId: "p1", timer: 3 }, { dato: "2026-11-05", prosjektId: "p2", timer: 1.5 }] });
  });
  it.each([
    ["full dag", { dato: "2026-11-04", prosjektId: "p1", timer: 2 }],
    ["helg", { dato: "2026-11-07", prosjektId: "p1", timer: 2 }],
    ["fortid", { dato: "2026-10-30", prosjektId: "p1", timer: 2 }],
    ["prosjekt man ikke er med på", { dato: "2026-11-02", prosjektId: "p9", timer: 2 }],
    ["negative timer", { dato: "2026-11-02", prosjektId: "p1", timer: -2 }],
    ["tekst som timer", { dato: "2026-11-02", prosjektId: "p1", timer: "2" }],
    ["tom rad", null],
  ])("fjerner %s", (_navn, rad) => {
    expect(kontrollerPlan([rad], s)).toEqual({ linjer: [], endret: true });
  });
});

describe("endringer uten språkmodell", () => {
  // Planen fra skjermbildet: hele uka på ett prosjekt, godkjent.
  const full = ["02", "03", "04", "05", "06"].map((d, i): PlanBlokk => ({ id: `f${i}`, konsulentId: "k1", prosjektId: "p1", omfang: "dag", dato: `2026-11-${d}`, timer: 7.5 }));
  const { g, s } = grunnlag({ blokker: full });
  const forrige = { linjer: full.map(({ dato, prosjektId, timer }) => ({ dato, prosjektId, timer })), lagret: true };

  it("endrer en godkjent plan til 2 timer hver dag, og leser ikke «bruke 7,5t» som uke 7", () => {
    const r = regelsvar("Det er urealistisk at jeg kommer til å bruke 7,5t på dette. Kan du endre til 2t hver dag.", s, forrige);
    expect(r.erstatterUke).toBe(45);
    expect(r.plan.map((l) => l.timer)).toEqual([2, 2, 2, 2, 2]);
    expect(kontrollerPlan(r.plan, s, 45)).toEqual({ linjer: r.plan, endret: false });
    expect(prognoseMedPlan(g, r.plan, ukasBlokker(g, s, 45))).toBeLessThan(s.årsprognose);
  });

  it("bytter én dag til et annet prosjekt og lar resten stå", () => {
    const r = regelsvar("Hold fredag til internt", s, forrige);
    expect(r.plan.map((l) => [l.prosjektId, l.timer])).toEqual([["p1", 7.5], ["p1", 7.5], ["p1", 7.5], ["p1", 7.5], ["p8", 7.5]]);
  });

  it("endrer én dag, fjerner en dag og tømmer uka", () => {
    expect(regelsvar("4 timer på tirsdag", s, forrige).plan.map((l) => l.timer)).toEqual([7.5, 4, 7.5, 7.5, 7.5]);
    expect(regelsvar("Fjern onsdag", s, forrige).plan).toHaveLength(4);
    expect(regelsvar("Tøm uka", s, forrige)).toMatchObject({ plan: [], erstatterUke: 45 });
  });

  it("sier fra når det ikke er plass", () => {
    const r = regelsvar("Sett 12 timer på mandag", s, forrige);
    expect(r.plan[0].timer).toBe(7.5);
    expect(r.svar).toContain("ikke plass");
  });

  it("endrer et forslag som ikke er godkjent, uten å erstatte noe", () => {
    const tom = grunnlag({ blokker: [] }).s;
    const r = regelsvar("Endre til 5 timer hver dag", tom, { linjer: foreslåUkeplan(tom), lagret: false });
    expect(r.erstatterUke).toBeUndefined();
    expect(r.plan.map((l) => l.timer)).toEqual([5, 5, 5, 5, 5]);
  });

  it("tar ikke spørsmål om timer som en endring", () => {
    expect(regelsvar("Hvorfor mangler jeg 300 timer på målet?", s).plan).toEqual([]);
  });

  it("gir ny versjon når blokkene i uka endres", () => {
    expect(blokkVersjon(full)).not.toBe(blokkVersjon([{ ...full[0], timer: 2 }, ...full.slice(1)]));
  });
});

describe("harUkjenteTall", () => {
  it("godtar tall fra dataene og summer av planen, men ikke oppdiktede", () => {
    const plan = [{ dato: "2026-11-02", prosjektId: "p1", timer: 7.5 }, { dato: "2026-11-03", prosjektId: "p1", timer: 7.5 }];
    expect(harUkjenteTall("Du er 42 timer bak, så vi bruker 15 timer.", plan, ["42 timer"])).toBe(false);
    expect(harUkjenteTall("Du er på 94 %.", [], ["94,3 %"])).toBe(false);
    expect(harUkjenteTall("Du når 93 % i år.", plan, ["42 timer"])).toBe(true);
  });
});

describe("spørSpråkmodell", () => {
  const { s } = grunnlag();
  const meldinger = [{ rolle: "bruker" as const, tekst: "Hjelp meg" }];
  const klient = (tekst: string, stop_reason = "end_turn") => {
    const create = vi.fn().mockResolvedValue({ stop_reason, content: [{ type: "text", text: tekst }] });
    return { k: { messages: { create } } as never, create };
  };

  it("bruker svaret, og sender aldri navn på konsulenten", async () => {
    const { k, create } = klient(JSON.stringify({ svar: "Klart!", plan: [], oppfolging: ["Ja", "Nei"] }));
    expect(await spørSpråkmodell(meldinger, s, k)).toEqual({ svar: "Klart!", plan: [], erstatterUke: undefined, visProsjekter: false, oppfølging: ["Ja", "Nei"], ukjenteTall: false });
    expect(create.mock.calls[0][0].model).toBe("claude-haiku-5-5");
    expect(JSON.stringify(create.mock.calls[0][0])).not.toContain("k1");
  });

  it("skriver navn i stedet for id-er, og holder planen til én uke", async () => {
    const plan = [{ dato: "2026-11-02", prosjektId: "p1", timer: 2 }, { dato: "2026-11-09", prosjektId: "p1", timer: 2 }];
    const { k } = klient(JSON.stringify({ svar: "Alfa (p1) først, så p2.", plan, oppfolging: [] }));
    expect(await spørSpråkmodell(meldinger, s, k)).toMatchObject({ svar: "Alfa først, så Beta.", plan: [plan[0]] });
  });

  it("retter feil antall dager og datoer på maskinformat", async () => {
    const plan = ["2026-11-02", "2026-11-03", "2026-11-05"].map((dato) => ({ dato, prosjektId: "p1", timer: 2 }));
    const { k } = klient(JSON.stringify({ svar: "Jeg foreslår fire fakturerbare arbeidsdager fra 2026-11-02.", plan, oppfolging: [] }));
    expect((await spørSpråkmodell(meldinger, s, k))?.svar).toBe("Jeg foreslår tre fakturerbare arbeidsdager fra 2.11.");
  });

  it("gir undefined uten nøkkel, ved avslag, ugyldig JSON og feil", async () => {
    const stille = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await spørSpråkmodell(meldinger, s, undefined)).toBeUndefined();
    expect(await spørSpråkmodell(meldinger, s, klient("", "refusal").k)).toBeUndefined();
    expect(await spørSpråkmodell(meldinger, s, klient("ikke json").k)).toBeUndefined();
    expect(await spørSpråkmodell(meldinger, s, { messages: { create: vi.fn().mockRejectedValue(new Error("nett")) } } as never)).toBeUndefined();
    stille.mockRestore();
  });
});
