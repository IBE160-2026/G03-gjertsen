// Kobler samtalen (samtale.ts) til datalaget for én konsulent.
import { beregnSnapshot, lagKapasitetGrunnlag } from "./domain";
import { ledigeProsjekter } from "./samarbeid";
import { lagSamtaleGrunnlag } from "./samtale";
import { konsulentensProsjekter } from "./tilgang";

export function hentSamtaleGrunnlag(konsulentId: string) {
  const kapasitet = lagKapasitetGrunnlag(konsulentId)!;
  const mine = konsulentensProsjekter(konsulentId);
  const mineIder = new Set(mine.map((p) => p.id));
  const ledige = ledigeProsjekter().filter((p) => !mineIder.has(p.id));
  return { kapasitet, samtale: lagSamtaleGrunnlag(kapasitet, beregnSnapshot(konsulentId)!, mine, ledige) };
}
