// Oppretter et nytt prosjekt (PRD FR-25).
import { NextResponse } from "next/server";
import { feil, krevBruker } from "@/lib/api";
import { opprettProsjekt } from "@/lib/prosjekter";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const b = await krevBruker();
  if (!b.ok) return b.svar;
  const r = opprettProsjekt(b.verdi, await req.json().catch(() => null));
  if (!r.ok) return feil(400, r.feil);
  return NextResponse.json({ prosjekt: r.lagret }, { status: 201 });
}
