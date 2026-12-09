// Endrer (flytter, endrer timer) eller sletter en planblokk (PRD FR-4).
import { NextResponse } from "next/server";
import { krevKonsulent, feil } from "@/lib/api";
import { beregnSnapshot } from "@/lib/domain";
import { hentPlanblokker, oppdaterPlanblokk, slettPlanblokk } from "@/lib/store";
import { validerPlanblokk } from "@/lib/validering";
import { planblokkKontekst } from "@/lib/planlegging";

export const dynamic = "force-dynamic";

type Kontekst = { params: Promise<{ id: string; blokkId: string }> };

export async function PATCH(req: Request, { params }: Kontekst) {
  const { id, blokkId } = await params;
  const tilgang = await krevKonsulent(id, { skriv: true });
  if (!tilgang.ok) return tilgang.svar;

  const gammel = hentPlanblokker(id).find((b) => b.id === blokkId);
  if (!gammel) return feil(404, "Fant ikke planblokken.");

  const endring = (await req.json().catch(() => null)) ?? {};
  const resultat = validerPlanblokk({ ...gammel, ...endring }, planblokkKontekst(id));
  if (!resultat.ok) return feil(400, resultat.feil);

  const blokk = oppdaterPlanblokk(id, blokkId, resultat.blokk);
  return NextResponse.json({ blokk, snapshot: beregnSnapshot(id) });
}

export async function DELETE(_req: Request, { params }: Kontekst) {
  const { id, blokkId } = await params;
  const tilgang = await krevKonsulent(id, { skriv: true });
  if (!tilgang.ok) return tilgang.svar;
  if (!slettPlanblokk(id, blokkId)) return feil(404, "Fant ikke planblokken.");
  return NextResponse.json({ snapshot: beregnSnapshot(id) });
}
