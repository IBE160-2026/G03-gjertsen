// Brukes av leder-dashbordet: liste over konsulenter (ev. filtrert på
// lederId) med ferdig beregnet UtilizationSnapshot for hver.
import { NextResponse, type NextRequest } from "next/server";
import { hentKonsulenter, hentKonsulenterForLeder } from "@/lib/store";
import { beregnSnapshot } from "@/lib/domain";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const lederId = req.nextUrl.searchParams.get("lederId");
  const konsulenter = lederId ? hentKonsulenterForLeder(lederId) : hentKonsulenter();

  const resultat = konsulenter.map((k) => ({
    konsulent: k,
    snapshot: beregnSnapshot(k.id),
  }));

  return NextResponse.json(resultat);
}
