// Samtalen om uka (PRD FR-27): planforslag kontrolleres av reglene, og
// språkmodellen kan aldri planlegge mer enn det er plass til.
import { describe, expect, it, vi } from "vitest";
import type { KapasitetGrunnlag } from "../src/lib/kapasitet";
import { foreslåUkeplan, kontrollerPlan, lagSamtaleGrunnlag, prognoseMedPlan, regelsvar } from "../src/lib/samtale";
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
  return { g, s: lagSamtaleGrunnlag(g, { hint: "Du ligger bak.", faktureringsgradYTD: 0.5 }, [A, B, I], [ÅPENT]) };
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
    expect(await spørSpråkmodell(meldinger, s, k)).toEqual({ svar: "Klart!", plan: [], oppfølging: ["Ja", "Nei"], ukjenteTall: false });
    expect(create.mock.calls[0][0].model).toBe("claude-haiku-5-5");
    expect(JSON.stringify(create.mock.calls[0][0])).not.toContain("k1");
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
