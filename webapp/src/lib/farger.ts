// Prosjektfarger: én kategorisk farge per prosjekt i fast rekkefølge
// (dataviz-skillens referansepalett, se globals.css). Fargen følger
// prosjektet, aldri rangering — et prosjekt har samme farge overalt.
// Interne prosjekter og prosjekter utover sju får den nøytrale gråfargen.

import type { Project } from "./types";

const SLOTS = 7;

export function prosjektFarge(prosjektId: string | null, prosjekter: Project[]): string {
  if (!prosjektId) return "var(--series-nøytral)";
  const fakturerbare = prosjekter.filter((p) => p.fakturerbar);
  const indeks = fakturerbare.findIndex((p) => p.id === prosjektId);
  if (indeks < 0 || indeks >= SLOTS) return "var(--series-nøytral)";
  return `var(--series-${indeks + 1})`;
}
