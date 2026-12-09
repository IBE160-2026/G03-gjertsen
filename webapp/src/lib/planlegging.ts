// Kontekst for validering av planblokker (PRD FR-4), delt av API-rutene.
import { fraværPerDag, tilgjengeligeTimerPåDag } from "./kapasitet";
import { hentAsOfDate, hentProsjekter, hentTimeføringer } from "./store";
import type { PlanblokkKontekst } from "./validering";

export function planblokkKontekst(konsulentId: string): PlanblokkKontekst {
  const fravær = fraværPerDag(hentTimeføringer(konsulentId));
  return {
    idag: hentAsOfDate(),
    // Alle prosjekter i selskapet kan planlegges på; et prosjekt man planlegger
    // på kommer automatisk inn i prosjektlista (PRD FR-4, FR-25).
    tillatteProsjekter: hentProsjekter(),
    tilgjengeligPåDag: (dato: string) => tilgjengeligeTimerPåDag(dato, fravær),
  };
}
