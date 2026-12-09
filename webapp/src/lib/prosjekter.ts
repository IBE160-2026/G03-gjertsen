// Opprettelse av nye prosjekter (PRD FR-25). Alle innloggede roller kan
// opprette et prosjekt; reglene under er rene og testes i tests/prosjekter.test.ts.

import { hentPorteføljer, hentProsjekter, leggTilProsjekt } from "./store";
import type { Bruker, Portfolio, Project } from "./types";

export type NyttProsjektResultat =
  | { ok: true; prosjekt: Omit<Project, "id"> }
  | { ok: false; feil: string };

export function validerNyttProsjekt(body: unknown, eksisterende: Project[], porteføljer: Portfolio[]): NyttProsjektResultat {
  if (!body || typeof body !== "object") return { ok: false, feil: "Ugyldig forespørsel." };
  const { navn, kunde, fakturerbar, portefoljeId } = body as Record<string, unknown>;

  const rentNavn = typeof navn === "string" ? navn.trim().replace(/\s+/g, " ") : "";
  if (rentNavn.length < 2 || rentNavn.length > 80) return { ok: false, feil: "Prosjektnavnet må være mellom 2 og 80 tegn." };
  if (eksisterende.some((p) => p.navn.trim().toLowerCase() === rentNavn.toLowerCase())) {
    return { ok: false, feil: `Det finnes allerede et prosjekt som heter «${rentNavn}».` };
  }
  if (typeof fakturerbar !== "boolean") return { ok: false, feil: "Velg om prosjektet er fakturerbart." };

  const renKunde = typeof kunde === "string" ? kunde.trim().slice(0, 80) : "";
  if (fakturerbar && !renKunde) return { ok: false, feil: "Et fakturerbart prosjekt må ha en kunde." };

  let portefølje: string | null = null;
  if (portefoljeId !== undefined && portefoljeId !== null && portefoljeId !== "") {
    if (typeof portefoljeId !== "string" || !porteføljer.some((p) => p.id === portefoljeId)) {
      return { ok: false, feil: "Ukjent portefølje." };
    }
    portefølje = portefoljeId;
  }
  // Interne prosjekter hører ikke til en kundeportefølje.
  if (!fakturerbar) portefølje = null;

  return { ok: true, prosjekt: { navn: rentNavn, kunde: renKunde || "—", fakturerbar, portefoljeId: portefølje } };
}

export function opprettProsjekt(_bruker: Bruker, body: unknown): NyttProsjektResultat & { lagret?: Project } {
  const r = validerNyttProsjekt(body, hentProsjekter(), hentPorteføljer());
  if (!r.ok) return r;
  return { ...r, lagret: leggTilProsjekt(r.prosjekt) };
}
