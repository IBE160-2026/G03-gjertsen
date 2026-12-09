// Porteføljelederen godtar eller avslår en bli-med-forespørsel (PRD FR-18).
import { NextResponse } from "next/server";
import { feil, krevBruker } from "@/lib/api";
import { svarPåForespørsel } from "@/lib/samarbeid";

export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ fid: string }> }) {
  const b = await krevBruker();
  if (!b.ok) return b.svar;
  const body = await req.json().catch(() => ({}));
  const u = svarPåForespørsel(b.verdi, (await params).fid, body?.svar);
  return u.ok ? NextResponse.json({ forespørsel: u.verdi }) : feil(u.status, u.feil);
}
