// En konsulent ber om å bli med på et ledig prosjekt (PRD FR-18).
import { NextResponse } from "next/server";
import { feil, krevBruker } from "@/lib/api";
import { bliMed } from "@/lib/samarbeid";

export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ pid: string }> }) {
  const b = await krevBruker();
  if (!b.ok) return b.svar;
  const body = await req.json().catch(() => ({}));
  const u = bliMed(b.verdi, (await params).pid, body?.hilsen);
  return u.ok ? NextResponse.json({ forespørsel: u.verdi }, { status: 201 }) : feil(u.status, u.feil);
}
