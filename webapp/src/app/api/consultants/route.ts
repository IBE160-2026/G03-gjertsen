// Konsulentene i den innloggede brukerens synsfelt (PRD FR-20), med ferdig
// beregnet UtilizationSnapshot for hver.
import { NextResponse } from "next/server";
import { krevBruker } from "@/lib/api";
import { beregnSnapshot } from "@/lib/domain";
import { hentKonsulent } from "@/lib/store";
import { synligeKonsulenter } from "@/lib/tilgang";

export const dynamic = "force-dynamic";

export async function GET() {
  const b = await krevBruker();
  if (!b.ok) return b.svar;
  return NextResponse.json(
    synligeKonsulenter(b.verdi).map((id) => ({ konsulent: hentKonsulent(id), snapshot: beregnSnapshot(id) })),
  );
}
