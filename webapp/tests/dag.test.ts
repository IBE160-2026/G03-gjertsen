import { describe, expect, it } from "vitest";
import { beregnDagEndringer } from "../src/lib/dag";
import { validerPlanblokk } from "../src/lib/validering";
import type { Project, TimeEntry } from "../src/lib/types";

const PROSJEKTER: Project[] = [
  { id: "p1", navn: "Kunde", kunde: "K", fakturerbar: true, portefoljeId: null },
  { id: "p2", navn: "Annen kunde", kunde: "K2", fakturerbar: true, portefoljeId: null },
  { id: "p8", navn: "Internt", kunde: "—", fakturerbar: false, portefoljeId: null },
];
const ctx = { asOfDate: "2026-10-29", prosjekter: PROSJEKTER };
const DATO = "2026-10-28";

const manuell: TimeEntry = { id: "e1", konsulentId: "k1", dato: DATO, prosjektId: "p1", timer: 4, type: "fakturerbar" };
const fraClockify: TimeEntry = { id: "e2", konsulentId: "k1", dato: DATO, prosjektId: "p2", timer: 2, type: "fakturerbar", kilde: "clockify", eksternId: "c1" };

describe("beregnDagEndringer (PRD FR-7)", () => {
  it("oppretter nye, oppdaterer endrede og sletter fjernede manuelle føringer", () => {
    const eldre: TimeEntry = { ...manuell, id: "e3", type: "internt", prosjektId: null, timer: 1 };
    const r = beregnDagEndringer(
      DATO,
      [
        { id: "e1", type: "fakturerbar", prosjektId: "p1", timer: 5 },
        { type: "fakturerbar", prosjektId: "p2", timer: 2.5 },
      ],
      [manuell, eldre],
      ctx,
    );
    expect(r).toEqual({
      ok: true,
      endringer: {
        opprett: [{ dato: DATO, type: "fakturerbar", prosjektId: "p2", timer: 2.5 }],
        oppdater: [{ id: "e1", endring: { type: "fakturerbar", prosjektId: "p1", timer: 5 } }],
        slett: ["e3"],
      },
    });
  });

  it("rører aldri føringer fra integrasjoner, men teller dem mot 24 timer", () => {
    const r = beregnDagEndringer(DATO, [], [manuell, fraClockify], ctx);
    expect(r.ok && r.endringer.slett).toEqual(["e1"]);
    const forMye = beregnDagEndringer(DATO, [{ type: "fakturerbar", prosjektId: "p1", timer: 22.5 }], [fraClockify], ctx);
    expect(forMye.ok).toBe(false);
  });

  it("avviser samme prosjekt to ganger på én dag (én Tripletex-føring per prosjekt/dag)", () => {
    const r = beregnDagEndringer(
      DATO,
      [
        { type: "fakturerbar", prosjektId: "p1", timer: 2 },
        { type: "fakturerbar", prosjektId: "p1", timer: 3 },
      ],
      [],
      ctx,
    );
    expect(r).toMatchObject({ ok: false, feil: expect.stringMatching(/én gang/) });
  });

  it("avviser timer som ikke er halvtimer, og ukjente føringer", () => {
    expect(beregnDagEndringer(DATO, [{ type: "internt", prosjektId: null, timer: 1.25 }], [], ctx).ok).toBe(false);
    expect(beregnDagEndringer(DATO, [{ id: "finnes-ikke", type: "internt", prosjektId: null, timer: 1 }], [], ctx).ok).toBe(false);
  });

  it("avviser dager fram i tid", () => {
    expect(beregnDagEndringer("2026-10-30", [], [], ctx).ok).toBe(true); // tom dag er greit å "lagre"
    expect(beregnDagEndringer("2026-10-30", [{ type: "internt", prosjektId: null, timer: 1 }], [], ctx).ok).toBe(false);
  });
});

describe("validerPlanblokk (PRD FR-4)", () => {
  const pctx = {
    idag: "2026-11-04",
    tillatteProsjekter: PROSJEKTER.filter((p) => p.id !== "p2"),
    tilgjengeligPåDag: (d: string) => (["2026-11-07", "2026-11-08"].includes(d) ? 0 : 7.5),
  };

  it("godtar en ukeblokk på mandagen i inneværende uke, også når mandagen er passert", () => {
    expect(validerPlanblokk({ prosjektId: "p1", omfang: "uke", dato: "2026-11-02", timer: 22.5 }, pctx).ok).toBe(true);
  });

  it("krever mandag for ukeblokker og avviser passerte uker", () => {
    expect(validerPlanblokk({ prosjektId: "p1", omfang: "uke", dato: "2026-11-03", timer: 10 }, pctx).ok).toBe(false);
    expect(validerPlanblokk({ prosjektId: "p1", omfang: "uke", dato: "2026-10-26", timer: 10 }, pctx).ok).toBe(false);
  });

  it("avviser ukeblokker når arbeidsdagene i uka er over", () => {
    expect(validerPlanblokk({ prosjektId: "p1", omfang: "uke", dato: "2026-11-02", timer: 7.5 }, { ...pctx, idag: "2026-11-08" })).toMatchObject({ ok: false, feil: expect.stringContaining("ingen arbeidstid") });
  });

  it("avviser dagsblokker i fortiden og på dager uten tilgjengelige timer", () => {
    expect(validerPlanblokk({ prosjektId: "p1", omfang: "dag", dato: "2026-11-03", timer: 2 }, pctx).ok).toBe(false);
    expect(validerPlanblokk({ prosjektId: "p1", omfang: "dag", dato: "2026-11-07", timer: 2 }, pctx).ok).toBe(false);
    expect(validerPlanblokk({ prosjektId: "p1", omfang: "dag", dato: "2026-11-05", timer: 2 }, pctx).ok).toBe(true);
  });

  it("avviser ukjente prosjekter og timer som ikke er halvtimer", () => {
    expect(validerPlanblokk({ prosjektId: "p2", omfang: "dag", dato: "2026-11-05", timer: 2 }, pctx)).toMatchObject({ ok: false, feil: "Ukjent prosjekt." });
    expect(validerPlanblokk({ prosjektId: "p1", omfang: "dag", dato: "2026-11-05", timer: 1.2 }, pctx).ok).toBe(false);
  });
});
