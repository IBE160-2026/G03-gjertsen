// Fører én timeføring (enkelt-API; dagsrammen bruker /dag/[dato]). Bare
// konsulenten selv kan føre. Skrives til Tripletex når konsulenten er koblet
// dit (PRD FR-23). Reglene ligger i lib/validering.ts.
import { NextResponse } from "next/server";
import { krevKonsulent, feil } from "@/lib/api";
import { beregnSnapshot, hentHistorikk } from "@/lib/domain";
import { skrivDagTilTripletex } from "@/lib/integrasjoner/skriv";
import { hentAsOfDate, hentProsjekter, hentTimeføringer, leggTilTimeføring } from "@/lib/store";
import { validerTimeføring } from "@/lib/validering";

export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const tilgang = await krevKonsulent(id, { skriv: true });
  if (!tilgang.ok) return tilgang.svar;

  const body = await req.json().catch(() => null);
  const føringer = hentTimeføringer(id);
  const resultat = validerTimeføring(body, {
    asOfDate: hentAsOfDate(),
    prosjekter: hentProsjekter(),
    timerFørtSammeDag: (dato) => føringer.filter((e) => e.dato === dato).reduce((s, e) => s + e.timer, 0),
  });
  if (!resultat.ok) return feil(400, resultat.feil);

  const entry = leggTilTimeføring({ konsulentId: id, ...resultat.føring });
  const tripletex = await skrivDagTilTripletex(id, { nye: [entry], oppdaterte: [], slettede: [] });
  return NextResponse.json(
    { entry, snapshot: beregnSnapshot(id), historikk: hentHistorikk(id), tripletex },
    { status: 201 },
  );
}
