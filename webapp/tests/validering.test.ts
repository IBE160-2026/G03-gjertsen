import { describe, expect, it } from "vitest";
import { validerTimeføring, type ValideringsKontekst } from "../src/lib/validering";
import type { Project } from "../src/lib/types";

const PROSJEKTER: Project[] = [
  { id: "p1", navn: "Kundeprosjekt", kunde: "Kunde AS", fakturerbar: true, portefoljeId: null },
  { id: "p8", navn: "Internt verktøy", kunde: "—", fakturerbar: false, portefoljeId: null },
];

function ctx(overstyr: Partial<ValideringsKontekst> = {}): ValideringsKontekst {
  return {
    asOfDate: "2026-10-29",
    prosjekter: PROSJEKTER,
    timerFørtSammeDag: () => 0,
    ...overstyr,
  };
}

const gyldig = { dato: "2026-10-28", type: "fakturerbar", prosjektId: "p1", timer: 7.5 };

describe("validerTimeføring", () => {
  it("godtar en gyldig fakturerbar føring", () => {
    const r = validerTimeføring(gyldig, ctx());
    expect(r).toEqual({ ok: true, føring: { dato: "2026-10-28", type: "fakturerbar", prosjektId: "p1", timer: 7.5 } });
  });

  it("nuller ut prosjekt for ikke-fakturerbare typer", () => {
    const r = validerTimeføring({ ...gyldig, type: "internt" }, ctx());
    expect(r.ok && r.føring.prosjektId).toBe(null);
  });

  it("avviser datoer som ikke finnes, f.eks. 31. februar", () => {
    const r = validerTimeføring({ ...gyldig, dato: "2026-02-31" }, ctx());
    expect(r.ok).toBe(false);
  });

  it("avviser timer fram i tid (etter asOfDate), siden de ikke ville telt med", () => {
    const r = validerTimeføring({ ...gyldig, dato: "2026-10-30" }, ctx());
    expect(r).toMatchObject({ ok: false, feil: expect.stringMatching(/fram i tid/) });
  });

  it("avviser datoer i et tidligere år", () => {
    const r = validerTimeføring({ ...gyldig, dato: "2025-12-31" }, ctx());
    expect(r.ok).toBe(false);
  });

  it("avviser mer enn 24 timer totalt på samme dag", () => {
    const r = validerTimeføring({ ...gyldig, timer: 4 }, ctx({ timerFørtSammeDag: () => 21 }));
    expect(r).toMatchObject({ ok: false, feil: expect.stringMatching(/maks 24/) });
  });

  it("godtar nøyaktig 24 timer totalt på samme dag (grensetilfelle)", () => {
    const r = validerTimeføring({ ...gyldig, timer: 3 }, ctx({ timerFørtSammeDag: () => 21 }));
    expect(r.ok).toBe(true);
  });

  it("avviser ukjent prosjekt", () => {
    const r = validerTimeføring({ ...gyldig, prosjektId: "finnes-ikke" }, ctx());
    expect(r).toMatchObject({ ok: false, feil: expect.stringMatching(/Ukjent prosjekt/) });
  });

  it("avviser fakturerbare timer på et internt prosjekt", () => {
    const r = validerTimeføring({ ...gyldig, prosjektId: "p8" }, ctx());
    expect(r).toMatchObject({ ok: false, feil: expect.stringMatching(/ikke et fakturerbart/) });
  });

  it("avviser ugyldige timer og typer", () => {
    expect(validerTimeføring({ ...gyldig, timer: 0 }, ctx()).ok).toBe(false);
    expect(validerTimeføring({ ...gyldig, timer: "7.5" }, ctx()).ok).toBe(false);
    expect(validerTimeføring({ ...gyldig, type: "overtid" }, ctx()).ok).toBe(false);
    expect(validerTimeføring(null, ctx()).ok).toBe(false);
  });
});
