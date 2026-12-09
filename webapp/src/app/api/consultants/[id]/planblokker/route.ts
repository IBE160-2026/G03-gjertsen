// Oppretter en planblokk (PRD FR-4). Bare konsulenten selv kan planlegge.
import { NextResponse } from "next/server";
import { krevKonsulent, feil } from "@/lib/api";
import { beregnSnapshot } from "@/lib/domain";
import { planblokkKontekst } from "@/lib/planlegging";
import { leggTilPlanblokk } from "@/lib/store";
import { validerPlanblokk } from "@/lib/validering";

export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const tilgang = await krevKonsulent(id, { skriv: true });
  if (!tilgang.ok) return tilgang.svar;

  const resultat = validerPlanblokk(await req.json().catch(() => null), planblokkKontekst(id));
  if (!resultat.ok) return feil(400, resultat.feil);

  const blokk = leggTilPlanblokk({ konsulentId: id, ...resultat.blokk });
  return NextResponse.json({ blokk, snapshot: beregnSnapshot(id) }, { status: 201 });
}
