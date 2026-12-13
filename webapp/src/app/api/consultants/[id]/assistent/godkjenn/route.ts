// Konsulenten godkjenner et planforslag fra samtalen (PRD FR-27). Forslaget
// kontrolleres på nytt mot dagens plan, og lagres helt eller ikke i det hele tatt.
import { NextResponse } from "next/server";
import { feil, krevKonsulent } from "@/lib/api";
import { planblokkKontekst } from "@/lib/planlegging";
import { blokkVersjon, kontrollerPlan, ukasBlokker } from "@/lib/samtale";
import { hentSamtaleGrunnlag } from "@/lib/samtaleData";
import { leggTilPlanblokk, slettPlanblokk } from "@/lib/store";
import { validerPlanblokk } from "@/lib/validering";

export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const tilgang = await krevKonsulent(id, { skriv: true });
  if (!tilgang.ok) return tilgang.svar;

  const body = await req.json().catch(() => null);
  const linjer = body?.linjer;
  const erstatter = body?.erstatter ?? undefined;
  if (!Array.isArray(linjer) || (linjer.length === 0 && !erstatter)) return feil(400, "Det er ingen plan å legge inn.");
  if (erstatter && (typeof erstatter.ukenr !== "number" || typeof erstatter.versjon !== "string")) return feil(400, "Ugyldig forespørsel.");

  const { kapasitet, samtale } = hentSamtaleGrunnlag(id);
  const gamle = erstatter ? ukasBlokker(kapasitet, samtale, erstatter.ukenr) : [];
  // Er uka endret etter at forslaget ble laget, skal den ikke overskrives.
  if (erstatter && blokkVersjon(gamle) !== erstatter.versjon) return feil(409, "Planen for uka er endret i mellomtiden. Be om et nytt forslag.");
  const kontroll = kontrollerPlan(linjer, samtale, erstatter?.ukenr);
  if (kontroll.endret) return feil(409, "Planen passer ikke lenger med den ledige tiden din. Be om et nytt forslag.");

  const ctx = planblokkKontekst(id);
  const blokker = [];
  for (const l of kontroll.linjer) {
    const r = validerPlanblokk({ ...l, omfang: "dag" }, ctx);
    if (!r.ok) return feil(400, r.feil);
    blokker.push(r.blokk);
  }
  for (const b of gamle) slettPlanblokk(id, b.id);
  for (const b of blokker) leggTilPlanblokk({ konsulentId: id, ...b });
  return NextResponse.json({ lagtInn: blokker.length, fjernet: gamle.length }, { status: 201 });
}
