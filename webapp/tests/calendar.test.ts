import { describe, expect, it } from "vitest";
import {
  beregnFørstePåskedag,
  erGyldigISODato,
  leggTilDagerISO,
  erVirkedag,
  merkedag,
  norskeHelligdager,
  tellVirkedagerOgHelligdager,
  tilgjengeligeTimerForPeriode,
  virkedagerIMåned,
} from "../src/lib/calendar";

describe("beregnFørstePåskedag", () => {
  it("faller alltid på en søndag", () => {
    for (const year of [2024, 2025, 2026, 2027, 2030]) {
      expect(beregnFørstePåskedag(year).getDay()).toBe(0);
    }
  });

  it("faller i mars eller april", () => {
    const d = beregnFørstePåskedag(2026);
    expect([2, 3]).toContain(d.getMonth()); // 2 = mars, 3 = april (0-indeksert)
  });
});

describe("norskeHelligdager", () => {
  it("inneholder de fastsatte datoene", () => {
    const h = norskeHelligdager(2026);
    expect(h.has("2026-01-01")).toBe(true);
    expect(h.has("2026-05-01")).toBe(true);
    expect(h.has("2026-05-17")).toBe(true);
    expect(h.has("2026-12-25")).toBe(true);
    expect(h.has("2026-12-26")).toBe(true);
  });

  it("inneholder 12 helligdager per år", () => {
    expect(norskeHelligdager(2026).size).toBe(12);
  });
});

describe("erVirkedag", () => {
  it("mandag og fredag er virkedager, lørdag og søndag er det ikke", () => {
    // 2026-01-05 er en mandag
    expect(erVirkedag(new Date(2026, 0, 5))).toBe(true);
    expect(erVirkedag(new Date(2026, 0, 9))).toBe(true); // fredag
    expect(erVirkedag(new Date(2026, 0, 10))).toBe(false); // lørdag
    expect(erVirkedag(new Date(2026, 0, 11))).toBe(false); // søndag
  });
});

describe("merkedag", () => {
  it("gir navn på røde dager, også bevegelige og neste år", () => {
    expect(merkedag("2026-12-25")).toEqual({ navn: "1. juledag", rød: true });
    expect(merkedag("2027-01-01")).toEqual({ navn: "1. nyttårsdag", rød: true });
    expect(merkedag("2027-03-26")).toEqual({ navn: "Langfredag", rød: true });
  });
  it("kjenner julaften, som ikke er en rød dag", () => {
    expect(merkedag("2026-12-24")).toEqual({ navn: "Julaften", rød: false });
    expect(norskeHelligdager(2026).has("2026-12-24")).toBe(false);
    expect(merkedag("2026-12-23")).toBeUndefined();
  });
});

describe("tellVirkedagerOgHelligdager", () => {
  it("teller korrekt for en enkel uke uten helligdager", () => {
    // 2026-01-05 (mandag) til 2026-01-12 (eksklusiv) = 5 virkedager
    const r = tellVirkedagerOgHelligdager("2026-01-05", "2026-01-12");
    expect(r.virkedager).toBe(5);
    expect(r.helligdagerPåVirkedag).toBe(0);
  });

  it("1. mai 2026 (fredag) telles som helligdag på virkedag", () => {
    const r = tellVirkedagerOgHelligdager("2026-04-27", "2026-05-02");
    expect(r.helligdagerPåVirkedag).toBe(1);
  });
});

describe("tilgjengeligeTimerForPeriode", () => {
  it("5 virkedager uten helligdager/fravær = 37,5 timer", () => {
    expect(tilgjengeligeTimerForPeriode("2026-01-05", "2026-01-12")).toBeCloseTo(
      37.5,
      6,
    );
  });

  it("trekker fra fraværstimer direkte", () => {
    expect(
      tilgjengeligeTimerForPeriode("2026-01-05", "2026-01-12", 7.5),
    ).toBeCloseTo(30, 6);
  });

  it("går aldri under 0", () => {
    expect(
      tilgjengeligeTimerForPeriode("2026-01-05", "2026-01-12", 1000),
    ).toBe(0);
  });
});

describe("virkedagerIMåned", () => {
  it("gir et positivt antall virkedager for en vanlig måned", () => {
    expect(virkedagerIMåned("2026-11")).toBeGreaterThan(15);
    expect(virkedagerIMåned("2026-11")).toBeLessThanOrEqual(23);
  });
});

describe("erGyldigISODato / leggTilDagerISO", () => {
  it("godtar ekte datoer og avviser umulige", () => {
    expect(erGyldigISODato("2026-10-29")).toBe(true);
    expect(erGyldigISODato("2028-02-29")).toBe(true); // skuddår
    expect(erGyldigISODato("2026-02-29")).toBe(false);
    expect(erGyldigISODato("2026-02-31")).toBe(false);
    expect(erGyldigISODato("29.10.2026")).toBe(false);
  });

  it("flytter datoer i lokal tid, også over måneds- og årsskifte", () => {
    expect(leggTilDagerISO("2026-10-29", 1)).toBe("2026-10-30");
    expect(leggTilDagerISO("2026-10-31", 1)).toBe("2026-11-01");
    expect(leggTilDagerISO("2026-12-31", 1)).toBe("2027-01-01");
    // Sommertid slutter 25.10.2026 i Norge — toISOString()-baserte løsninger bommet her.
    expect(leggTilDagerISO("2026-10-25", 1)).toBe("2026-10-26");
  });
});
