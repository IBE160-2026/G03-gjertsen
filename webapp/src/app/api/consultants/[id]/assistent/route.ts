// Samtalen om hintet og uka (PRD FR-27). Svarer og foreslår, men lagrer
// ingenting — det skjer først i ./godkjenn. Bare konsulenten selv.
import { NextResponse } from "next/server";
import { feil, krevKonsulent } from "@/lib/api";
import { kontrollerPlan, prognoseMedPlan, regelsvar } from "@/lib/samtale";
import { hentSamtaleGrunnlag } from "@/lib/samtaleData";
import { MAKS_MELDINGER, MAKS_TEGN, spørSpråkmodell, type Samtalemelding } from "@/lib/samtaleLlm";

export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const tilgang = await krevKonsulent(id, { skriv: true });
  if (!tilgang.ok) return tilgang.svar;

  const inn = (await req.json().catch(() => null))?.meldinger;
  if (!Array.isArray(inn) || inn.length === 0) return feil(400, "Skriv en melding først.");

  const { kapasitet, samtale } = hentSamtaleGrunnlag(id);
  const alle: Samtalemelding[] = [];
  for (const m of inn.slice(-MAKS_MELDINGER)) {
    if ((m?.rolle !== "bruker" && m?.rolle !== "assistent") || typeof m.tekst !== "string" || !m.tekst.trim()) {
      return feil(400, "Ugyldig melding.");
    }
    if (m.rolle === "bruker" && m.tekst.length > MAKS_TEGN) return feil(400, `Meldingen kan ha maks ${MAKS_TEGN} tegn.`);
    alle.push({
      rolle: m.rolle,
      tekst: m.tekst.slice(0, 2000),
      plan: m.rolle === "assistent" ? kontrollerPlan(m.plan, samtale).linjer : undefined,
    });
  }
  const siste = alle.at(-1);
  if (siste?.rolle !== "bruker") return feil(400, "Skriv en melding først.");
  // En avkortet samtale kan begynne med et svar; den må starte med konsulenten.
  const meldinger = alle.slice(alle.findIndex((m) => m.rolle === "bruker"));

  const fraModell = await spørSpråkmodell(meldinger, samtale);
  const svar = fraModell ?? regelsvar(siste.tekst, samtale);
  const { linjer, endret } = kontrollerPlan(svar.plan, samtale);
  const prosjekt = new Map(samtale.prosjekter.map((p) => [p.id, p.navn]));
  const dag = new Map(samtale.dager.map((d) => [d.dato, d]));

  return NextResponse.json({
    svar: svar.svar,
    oppfølging: svar.oppfølging,
    kilde: fraModell ? "llm" : "regler",
    ukjenteTall: fraModell?.ukjenteTall ?? false,
    plan:
      linjer.length > 0
        ? {
            linjer: linjer.map((l) => ({
              ...l,
              prosjekt: prosjekt.get(l.prosjektId)!,
              ukedag: dag.get(l.dato)!.ukedag,
              ukenr: dag.get(l.dato)!.ukenr,
            })),
            justert: endret,
            prognoseFør: samtale.årsprognose,
            prognoseEtter: prognoseMedPlan(kapasitet, linjer),
          }
        : null,
  });
}
