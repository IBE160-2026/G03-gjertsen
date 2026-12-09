import { describe, expect, it } from "vitest";
import { konsulenterISynsfelt, mottakereFor, prosjektliste, type TilgangsData } from "../src/lib/tilgang";
import type { Bruker, Project, TimeEntry } from "../src/lib/types";

const P = (id: string, portefoljeId: string | null, fakturerbar = true): [string, Project] => [
  id,
  { id, navn: id, kunde: "K", fakturerbar, portefoljeId },
];

function data(over: Partial<TilgangsData> = {}): TilgangsData {
  const føring = (k: string, p: string, dato = "2026-10-20"): TimeEntry => ({
    id: `${k}-${p}-${dato}`,
    konsulentId: k,
    dato,
    prosjektId: p,
    timer: 7.5,
    type: "fakturerbar",
  });
  return {
    føringer: [føring("k1", "bank"), føring("k2", "helse"), føring("k3", "bank", "2026-05-01")],
    blokker: [],
    forespørsler: [],
    prosjekter: new Map([P("bank", "pf-1"), P("helse", "pf-2"), P("intern", null, false)]),
    porteføljer: [
      { id: "pf-1", navn: "Bank", lederId: "ola" },
      { id: "pf-2", navn: "Helse", lederId: "kari" },
    ],
    idag: "2026-10-29",
    ...over,
  };
}

const alle = ["k1", "k2", "k3"];
const ola: Bruker = { id: "ola", navn: "Ola", rolle: "porteføljeleder" };
const line: Bruker = { id: "line", navn: "Line", rolle: "daglig-leder" };
const k1: Bruker = { id: "k1", navn: "K1", rolle: "konsulent" };

describe("synsfelt (PRD FR-20)", () => {
  it("konsulenten ser bare seg selv", () => {
    expect(konsulenterISynsfelt(k1, alle, data())).toEqual(["k1"]);
  });

  it("daglig leder ser alle", () => {
    expect(konsulenterISynsfelt(line, alle, data())).toEqual(alle);
  });

  it("porteføljeleder ser bare konsulenter med prosjekter i porteføljen de siste 90 dagene", () => {
    // k3 førte på bank i mai — over 90 dager siden, så ikke lenger i porteføljen.
    expect(konsulenterISynsfelt(ola, alle, data())).toEqual(["k1"]);
  });

  it("en godtatt bli-med-forespørsel legger prosjektet i prosjektlista og konsulenten i porteføljen", () => {
    const d = data({ forespørsler: [{ id: "f1", konsulentId: "k2", prosjektId: "bank", status: "godtatt", opprettet: "2026-10-28" }] });
    expect(prosjektliste("k2", d).sort()).toEqual(["bank", "helse"]);
    expect(konsulenterISynsfelt(ola, alle, d)).toEqual(["k1", "k2"]);
  });

  it("planblokker framover teller også i prosjektlista", () => {
    const d = data({ blokker: [{ id: "b", konsulentId: "k2", prosjektId: "bank", omfang: "uke", dato: "2026-11-09", timer: 10 }] });
    expect(prosjektliste("k2", d)).toContain("bank");
  });
});

describe("mottakere (PRD FR-19)", () => {
  const ledere: Bruker[] = [ola, { id: "kari", navn: "Kari", rolle: "porteføljeleder" }, line];

  it("konsulenten kan skrive til sine porteføljeledere og daglig leder — ikke andres", () => {
    expect(mottakereFor(k1, alle, ledere, data()).sort()).toEqual(["line", "ola"]);
  });

  it("porteføljeleder kan skrive til konsulentene i porteføljen", () => {
    expect(mottakereFor(ola, alle, ledere, data())).toEqual(["k1"]);
  });
});
