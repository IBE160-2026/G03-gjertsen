// En konsulents status. Konsulenten selv og ledere med konsulenten i
// synsfeltet har tilgang (PRD FR-20).
import { NextResponse } from "next/server";
import { krevKonsulent } from "@/lib/api";
import { beregnSnapshot, hentHistorikk } from "@/lib/domain";
import { hentProsjekter } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const tilgang = await krevKonsulent(id, { skriv: false });
  if (!tilgang.ok) return tilgang.svar;
  const { bruker, konsulent } = tilgang.verdi;
  return NextResponse.json({
    konsulent,
    snapshot: beregnSnapshot(id),
    prosjekter: hentProsjekter(),
    // Ledere ser status, ikke enkeltføringer (PRD §7).
    historikk: bruker.id === id ? hentHistorikk(id) : undefined,
  });
}
