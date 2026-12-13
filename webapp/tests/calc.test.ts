import { describe, expect, it } from "vitest";
import { beregnFaktureringsgrad, beregnVarsel, genererHint } from "../src/lib/calc";

// Fasiteksemplene er hentet direkte fra product brief'ens "Beregningsregler"
// (_bmad-output/.../brief.md), som igjen stammer fra faglærers tilbakemelding.

describe("beregnFaktureringsgrad", () => {
  it("eksempel 1: 1400 av 1650 timer -> 84,8 % (over mål, 80 %)", () => {
    const grad = beregnFaktureringsgrad({
      fakturerbareTimerYTD: 1400,
      tilgjengeligeTimerYTD: 1650,
    });
    expect(grad).toBeCloseTo(0.8484848485, 6);
    expect(grad).toBeGreaterThan(0.8);
  });

  it("eksempel 3: 1320 av 1650 timer -> nøyaktig 80,0 % (grensetilfelle, på mål)", () => {
    const grad = beregnFaktureringsgrad({
      fakturerbareTimerYTD: 1320,
      tilgjengeligeTimerYTD: 1650,
    });
    expect(grad).toBeCloseTo(0.8, 10);
  });

  it("gir 0 i stedet for NaN/Infinity når det ikke finnes tilgjengelige timer", () => {
    expect(
      beregnFaktureringsgrad({
        fakturerbareTimerYTD: 0,
        tilgjengeligeTimerYTD: 0,
      }),
    ).toBe(0);
  });
});

describe("beregnVarsel", () => {
  it("eksempel 2: 1200/1650 hittil, 160 tilgjengelige og 80 planlagte timer i november -> varsel med 168 timer etterslep", () => {
    const resultat = beregnVarsel({
      mål: 0.8,
      tilgjengeligeTimerYTDInklKommendeMåned: 1650 + 160,
      fakturerbareTimerYTD: 1200,
      planlagtFakturerbareTimerKommendeMåned: 80,
    });
    expect(resultat.timerSomTrengs).toBeCloseTo(1448, 6);
    expect(resultat.projisertFakturerbareTimer).toBe(1280);
    expect(resultat.varselUtløst).toBe(true);
    expect(resultat.etterslepTimer).toBeCloseTo(168, 6);
  });

  it("eksempel 3 som varseltest: nøyaktig på mål utløser IKKE varsel (strengt mindre enn)", () => {
    const resultat = beregnVarsel({
      mål: 0.8,
      tilgjengeligeTimerYTDInklKommendeMåned: 1650,
      fakturerbareTimerYTD: 1320,
      planlagtFakturerbareTimerKommendeMåned: 0,
    });
    expect(resultat.varselUtløst).toBe(false);
    expect(resultat.etterslepTimer).toBe(0);
  });

  it("eksempel 1 som varseltest: klart over mål, ingen fremtidig timer planlagt -> ingen varsel", () => {
    const resultat = beregnVarsel({
      mål: 0.8,
      tilgjengeligeTimerYTDInklKommendeMåned: 1650,
      fakturerbareTimerYTD: 1400,
      planlagtFakturerbareTimerKommendeMåned: 0,
    });
    expect(resultat.varselUtløst).toBe(false);
  });
});

describe("genererHint", () => {
  it("fordeler etterslepet jevnt over gjenstående virkedager, når det er realistisk (<= 7,5 t/dag)", () => {
    const tekst = genererHint({
      etterslepTimer: 100,
      gjenståendeVirkedager: 20,
      prosjektNavn: "Prosjekt X",
      måned: "november",
    });
    expect(tekst).toContain("100");
    expect(tekst).toContain("5"); // 100 / 20 = 5 t/dag
    expect(tekst).toContain("Prosjekt X");
  });

  it("gir en positiv melding når det ikke er noe etterslep", () => {
    const tekst = genererHint({ etterslepTimer: 0, gjenståendeVirkedager: 10 });
    expect(tekst).toMatch(/på eller over årsmålet/);
  });

  it("håndterer 0 gjenstående virkedager uten å dele på null", () => {
    const tekst = genererHint({ etterslepTimer: 10, gjenståendeVirkedager: 0 });
    expect(tekst).not.toContain("Infinity");
    expect(tekst).not.toContain("NaN");
  });

  it("foreslår ALDRI mer enn en hel arbeidsdag ekstra per dag — sier det ærlig i stedet", () => {
    // 291 t / 20 virkedager = 14.55 t/dag, langt over en arbeidsdag.
    const tekst = genererHint({ etterslepTimer: 291, gjenståendeVirkedager: 20 });
    expect(tekst).not.toMatch(/\d+(\.\d+)? ekstra fakturerbar time\/dag/);
    expect(tekst).toContain("291");
    expect(tekst).toMatch(/måneder/);
  });

  it("foreslår ikke å ta igjen etterslepet etter nyttår når årsmålet ikke kan nås", () => {
    const tekst = genererHint({ etterslepTimer: 384, gjenståendeVirkedager: 13, måned: "resten av desember", kanNåMåletIÅr: false });
    expect(tekst).toContain("384");
    expect(tekst).toContain("ikke nok arbeidstid igjen til å nå det i år");
    expect(tekst).not.toMatch(/måneder/);
    expect(genererHint({ etterslepTimer: 384, gjenståendeVirkedager: 0, kanNåMåletIÅr: false })).toContain("1. januar");
  });
});
