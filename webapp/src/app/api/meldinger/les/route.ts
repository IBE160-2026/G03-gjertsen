// Markerer meldingene fra én person til den innloggede som lest (PRD FR-3).
import { NextResponse } from "next/server";
import { krevBruker } from "@/lib/api";
import { hentMeldinger, markerMeldingLest } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const b = await krevBruker();
  if (!b.ok) return b.svar;
  const { medId } = (await req.json().catch(() => ({}))) as { medId?: string };
  const uleste = hentMeldinger(b.verdi.id).filter((m) => m.tilId === b.verdi.id && m.fraId === medId && !m.lest);
  for (const m of uleste) markerMeldingLest(b.verdi.id, m.id);
  return NextResponse.json({ markert: uleste.length });
}
