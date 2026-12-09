// Sletter én manuell timeføring (PRD FR-9). Føringer fra integrasjoner
// rettes i kildesystemet, ikke her (FR-8).
import { NextResponse } from "next/server";
import { krevKonsulent, feil } from "@/lib/api";
import { beregnSnapshot, hentHistorikk } from "@/lib/domain";
import { skrivDagTilTripletex } from "@/lib/integrasjoner/skriv";
import { hentTimeføringer, slettTimeføring } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string; entryId: string }> }) {
  const { id, entryId } = await params;
  const tilgang = await krevKonsulent(id, { skriv: true });
  if (!tilgang.ok) return tilgang.svar;

  const føring = hentTimeføringer(id).find((e) => e.id === entryId);
  if (!føring) return feil(404, "Fant ikke timeføringen.");
  if (føring.kilde) return feil(409, "Føringer fra integrasjoner rettes i kildesystemet.");
  slettTimeføring(id, entryId);
  const tripletex = await skrivDagTilTripletex(id, { nye: [], oppdaterte: [], slettede: [føring] });
  return NextResponse.json({ snapshot: beregnSnapshot(id), historikk: hentHistorikk(id), tripletex });
}
