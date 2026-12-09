import { describe, expect, it } from "vitest";
import { validerNyttProsjekt } from "../src/lib/prosjekter";
import type { Portfolio, Project } from "../src/lib/types";

const FINNES: Project[] = [{ id: "p1", navn: "Kjernebank-modernisering", kunde: "Nordvest Bank", fakturerbar: true, portefoljeId: "pf-1" }];
const PF: Portfolio[] = [{ id: "pf-1", navn: "Bank og handel", lederId: "leder-2" }];

describe("validerNyttProsjekt (PRD FR-25)", () => {
  it("godtar et fakturerbart prosjekt med kunde og portefølje, og rydder i mellomrom", () => {
    expect(validerNyttProsjekt({ navn: "  Ny   nettbutikk ", kunde: "Molde Handel", fakturerbar: true, portefoljeId: "pf-1" }, FINNES, PF)).toEqual({
      ok: true,
      prosjekt: { navn: "Ny nettbutikk", kunde: "Molde Handel", fakturerbar: true, portefoljeId: "pf-1" },
    });
  });

  it("avviser duplikatnavn uavhengig av store og små bokstaver", () => {
    expect(validerNyttProsjekt({ navn: "kjernebank-modernisering", kunde: "X", fakturerbar: true }, FINNES, PF).ok).toBe(false);
  });

  it("krever kunde for fakturerbare prosjekter, men ikke for interne", () => {
    expect(validerNyttProsjekt({ navn: "Kundeprosjekt", fakturerbar: true }, FINNES, PF).ok).toBe(false);
    expect(validerNyttProsjekt({ navn: "Kompetanseheving", fakturerbar: false, portefoljeId: "pf-1" }, FINNES, PF)).toEqual({
      ok: true,
      prosjekt: { navn: "Kompetanseheving", kunde: "—", fakturerbar: false, portefoljeId: null },
    });
  });

  it("avviser for korte navn og ukjente porteføljer", () => {
    expect(validerNyttProsjekt({ navn: "X", kunde: "K", fakturerbar: true }, FINNES, PF).ok).toBe(false);
    expect(validerNyttProsjekt({ navn: "Gyldig", kunde: "K", fakturerbar: true, portefoljeId: "pf-9" }, FINNES, PF).ok).toBe(false);
  });
});
