// Henter den koblede konsulentens timer fra Clockify eller Tripletex og
// speiler dem inn i datalaget (PRD FR-21, FR-22). Trygt å kalle flere ganger.
import { NextResponse } from "next/server";
import { krevKonsulent, feil } from "@/lib/api";
import { beregnSnapshot, hentHistorikk } from "@/lib/domain";
import { ClockifyFeil } from "@/lib/integrasjoner/clockify";
import { erKobletTil, hentTripletexKlient } from "@/lib/integrasjoner/konfig";
import { TripletexFeil } from "@/lib/integrasjoner/tripletex";
import { hentProsjekter } from "@/lib/store";
import { synkroniserFraClockify, synkroniserFraTripletex } from "@/lib/sync";

export const dynamic = "force-dynamic";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string; kilde: string }> }) {
  const { id, kilde } = await params;
  const tilgang = await krevKonsulent(id, { skriv: true });
  if (!tilgang.ok) return tilgang.svar;
  if (kilde !== "clockify" && kilde !== "tripletex") return feil(404, "Ukjent integrasjon.");
  if (!erKobletTil(kilde, id)) {
    return feil(409, `${kilde === "clockify" ? "Clockify" : "Tripletex"} er ikke koblet til deg. Se README, «API-nøkler».`);
  }

  try {
    const resultat =
      kilde === "clockify" ? await synkroniserFraClockify(id) : await synkroniserFraTripletex(id, hentTripletexKlient()!);
    return NextResponse.json({
      resultat,
      snapshot: beregnSnapshot(id),
      historikk: hentHistorikk(id),
      prosjekter: hentProsjekter(),
    });
  } catch (e) {
    if (e instanceof ClockifyFeil || e instanceof TripletexFeil) return feil(502, e.message);
    throw e;
  }
}
