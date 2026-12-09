// Sender føringer merket «ikke sendt» til Tripletex på nytt (PRD FR-23).
import { NextResponse } from "next/server";
import { krevKonsulent, feil } from "@/lib/api";
import { sendIkkeSendte } from "@/lib/integrasjoner/skriv";

export const dynamic = "force-dynamic";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const tilgang = await krevKonsulent(id, { skriv: true });
  if (!tilgang.ok) return tilgang.svar;
  const resultat = await sendIkkeSendte(id);
  if (!resultat) return feil(409, "Tripletex er ikke koblet til deg.");
  return NextResponse.json({ resultat });
}
