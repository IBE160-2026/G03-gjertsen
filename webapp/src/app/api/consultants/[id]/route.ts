import { NextResponse } from "next/server";
import {
  hentKonsulent,
  hentPlan,
  hentProsjekter,
  hentTimeføringer,
  hentMeta,
} from "@/lib/store";
import { beregnSnapshot, nesteMåned } from "@/lib/domain";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const konsulent = hentKonsulent(id);
  if (!konsulent) {
    return NextResponse.json({ feil: "Fant ikke konsulenten." }, { status: 404 });
  }

  const { asOfDate } = hentMeta();
  const kommendeMåned = nesteMåned(asOfDate);
  const snapshot = beregnSnapshot(id);
  const plan = hentPlan(id, kommendeMåned);
  const prosjekter = hentProsjekter();

  // Siste 14 dagers historikk, nyeste først — nok til å vise konsulenten
  // hva som nylig er ført, uten å sende hele årets datamengde til klienten.
  const historikk = hentTimeføringer(id)
    .filter((e) => e.dato <= asOfDate)
    .sort((a, b) => (a.dato < b.dato ? 1 : -1))
    .slice(0, 14);

  return NextResponse.json({ konsulent, snapshot, plan, prosjekter, historikk, kommendeMåned });
}
