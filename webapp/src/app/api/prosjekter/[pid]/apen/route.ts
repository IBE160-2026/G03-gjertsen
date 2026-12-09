// Porteføljelederen merker et prosjekt som ledig (PUT) eller lukker det (DELETE) — PRD FR-16.
import { NextResponse } from "next/server";
import { feil, krevBruker } from "@/lib/api";
import { lukkProsjekt, åpneProsjekt } from "@/lib/samarbeid";

export const dynamic = "force-dynamic";

type Kontekst = { params: Promise<{ pid: string }> };

export async function PUT(req: Request, { params }: Kontekst) {
  const b = await krevBruker();
  if (!b.ok) return b.svar;
  const u = åpneProsjekt(b.verdi, (await params).pid, await req.json().catch(() => null));
  return u.ok ? NextResponse.json({ prosjekt: u.verdi }) : feil(u.status, u.feil);
}

export async function DELETE(_req: Request, { params }: Kontekst) {
  const b = await krevBruker();
  if (!b.ok) return b.svar;
  const u = lukkProsjekt(b.verdi, (await params).pid);
  return u.ok ? NextResponse.json({ prosjekt: u.verdi }) : feil(u.status, u.feil);
}
