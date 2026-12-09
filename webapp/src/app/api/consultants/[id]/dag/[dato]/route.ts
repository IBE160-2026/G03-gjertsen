// Lagrer en hel dag fra dagsrammen (PRD FR-7) og skriver endringene til
// Tripletex når konsulenten er koblet dit (FR-23).
import { NextResponse } from "next/server";
import { krevKonsulent, feil } from "@/lib/api";
import { beregnDagEndringer } from "@/lib/dag";
import { beregnSnapshot } from "@/lib/domain";
import { skrivDagTilTripletex } from "@/lib/integrasjoner/skriv";
import {
  hentAsOfDate,
  hentProsjekter,
  hentTimeføringer,
  leggTilTimeføring,
  oppdaterTimeføring,
  slettTimeføring,
} from "@/lib/store";

export const dynamic = "force-dynamic";

export async function PUT(req: Request, { params }: { params: Promise<{ id: string; dato: string }> }) {
  const { id, dato } = await params;
  const tilgang = await krevKonsulent(id, { skriv: true });
  if (!tilgang.ok) return tilgang.svar;

  const body = await req.json().catch(() => null);
  const eksisterende = hentTimeføringer(id);
  const resultat = beregnDagEndringer(dato, body?.blokker, eksisterende, {
    asOfDate: hentAsOfDate(),
    prosjekter: hentProsjekter(),
  });
  if (!resultat.ok) return feil(400, resultat.feil);

  const { opprett, oppdater, slett } = resultat.endringer;
  const slettede = eksisterende.filter((e) => slett.includes(e.id));
  for (const sid of slett) slettTimeføring(id, sid);
  for (const o of oppdater) oppdaterTimeføring(id, o.id, o.endring);
  const nye = opprett.map((f) => leggTilTimeføring({ konsulentId: id, ...f }));

  const tripletex = await skrivDagTilTripletex(id, {
    nye,
    oppdaterte: oppdater.map((o) => o.id),
    slettede,
  });

  return NextResponse.json({
    føringer: hentTimeføringer(id).filter((e) => e.dato === dato),
    snapshot: beregnSnapshot(id),
    tripletex,
  });
}
