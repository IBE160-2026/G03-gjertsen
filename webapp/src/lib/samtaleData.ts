// Kobler samtalen (samtale.ts) til datalaget for én konsulent.
import { beregnSnapshot, lagKapasitetGrunnlag } from "./domain";
import { ledigeProsjekter } from "./samarbeid";
import { lagSamtaleGrunnlag } from "./samtale";
import { hentForespørsler } from "./store";
import { konsulentensProsjekter } from "./tilgang";

export function hentSamtaleGrunnlag(konsulentId: string) {
  const kapasitet = lagKapasitetGrunnlag(konsulentId)!;
  const mine = konsulentensProsjekter(konsulentId);
  const mineIder = new Set(mine.map((p) => p.id));
  // Prosjekter konsulenten alt har spurt om å bli med på, er ikke et nytt tips.
  const spurt = new Set(hentForespørsler().filter((f) => f.konsulentId === konsulentId && f.status === "venter").map((f) => f.prosjektId));
  const ledige = ledigeProsjekter().filter((p) => !mineIder.has(p.id) && !spurt.has(p.id));
  return { kapasitet, samtale: lagSamtaleGrunnlag(kapasitet, beregnSnapshot(konsulentId)!, mine, ledige) };
}
