// Valgknapp-flyten: konsulenten deklarerer forventet fakturerbart arbeid for
// kommende måned (prosjekt + timer/dag), ikke fritekst. Se brief.md,
// "The Solution" punkt 3.
import { NextResponse } from "next/server";
import { settPlan, hentKonsulent, hentProsjekter } from "@/lib/store";
import { beregnSnapshot, nesteMåned } from "@/lib/domain";
import { hentMeta } from "@/lib/store";
import type { PlanValg } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!hentKonsulent(id)) {
    return NextResponse.json({ feil: "Fant ikke konsulenten." }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  if (!body || !Array.isArray(body.valg)) {
    return NextResponse.json({ feil: "Ugyldig forespørsel: 'valg' må være en liste." }, { status: 400 });
  }

  const gyldigeProsjektIder = new Set(hentProsjekter().map((p) => p.id));
  const valg: PlanValg[] = [];
  for (const v of body.valg) {
    if (!gyldigeProsjektIder.has(v?.prosjektId)) {
      return NextResponse.json({ feil: `Ukjent prosjekt: ${v?.prosjektId}` }, { status: 400 });
    }
    const timerPerDag = Number(v?.timerPerDag);
    if (!Number.isFinite(timerPerDag) || timerPerDag < 0 || timerPerDag > 7.5) {
      return NextResponse.json(
        { feil: "timerPerDag må være et tall mellom 0 og 7,5." },
        { status: 400 },
      );
    }
    valg.push({ prosjektId: v.prosjektId, timerPerDag });
  }

  const { asOfDate } = hentMeta();
  const måned = nesteMåned(asOfDate);
  const plan = settPlan({ konsulentId: id, måned, valg });

  return NextResponse.json({ plan, snapshot: beregnSnapshot(id) });
}
