// Sender en melding (PRD FR-19). Reglene for hvem som kan skrive til hvem
// ligger i lib/samarbeid.ts og lib/tilgang.ts.
import { NextResponse } from "next/server";
import { feil, krevBruker } from "@/lib/api";
import { sendMelding } from "@/lib/samarbeid";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const b = await krevBruker();
  if (!b.ok) return b.svar;
  const body = await req.json().catch(() => ({}));
  const u = sendMelding(b.verdi, body?.tilId, body?.tekst);
  return u.ok ? NextResponse.json({ melding: u.verdi }, { status: 201 }) : feil(u.status, u.feil);
}
