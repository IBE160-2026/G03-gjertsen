// Samtalen om hintet og uka (PRD FR-27). Svarer og foreslår, men lagrer
// ingenting — det skjer først i ./godkjenn. Bare konsulenten selv.
import { NextResponse } from "next/server";
import { feil, krevKonsulent } from "@/lib/api";
import { mandagIUke } from "@/lib/kapasitet";
import { blokkVersjon, kontrollerPlan, prognoseMedPlan, regelsvar, ukasBlokker, type ForrigePlan, type SamtaleGrunnlag } from "@/lib/samtale";
import { hentSamtaleGrunnlag } from "@/lib/samtaleData";
import { MAKS_MELDINGER, MAKS_TEGN, spørSpråkmodell, type Samtalemelding } from "@/lib/samtaleLlm";

export const dynamic = "force-dynamic";

/** Planen fra et tidligere svar, slik nettleseren sendte den tilbake — kontrollert på nytt. */
function lesForrigePlan(p: unknown, s: SamtaleGrunnlag): ForrigePlan | undefined {
  if (!p || typeof p !== "object") return undefined;
  const { linjer, erstatterUke, lagret } = p as Record<string, unknown>;
  const uke = typeof erstatterUke === "number" ? erstatterUke : undefined;
  // En godkjent plan opptar selv timene sine, så den måles mot hele arbeidstiden.
  const første = Array.isArray(linjer) ? linjer[0]?.dato : undefined;
  const målUke = lagret === true ? (uke ?? s.dager.find((d) => d.dato === første)?.ukenr) : uke;
  return { linjer: kontrollerPlan(linjer, s, målUke).linjer, erstatterUke: uke, lagret: lagret === true };
}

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
      plan: m.rolle === "assistent" ? lesForrigePlan(m.plan, samtale) : undefined,
    });
  }
  const siste = alle.at(-1);
  if (siste?.rolle !== "bruker") return feil(400, "Skriv en melding først.");
  // En avkortet samtale kan begynne med et svar; den må starte med konsulenten.
  const meldinger = alle.slice(alle.findIndex((m) => m.rolle === "bruker"));

  const fraModell = await spørSpråkmodell(meldinger, samtale);
  const svar = fraModell ?? regelsvar(siste.tekst, samtale, meldinger.findLast((m) => m.plan)?.plan);
  // Er det ingenting å erstatte i uka, er forslaget bare en vanlig utfylling.
  const gamle = svar.erstatterUke === undefined ? [] : ukasBlokker(kapasitet, samtale, svar.erstatterUke);
  const erstatterUke = gamle.length > 0 ? svar.erstatterUke : undefined;
  const { linjer, endret } = kontrollerPlan(svar.plan, samtale, erstatterUke);
  const førsteDag = linjer[0]?.dato ?? samtale.dager.find((d) => d.ukenr === erstatterUke)?.dato;
  // En tom plan er bare et forslag når det var meningen å tømme uka.
  const harForslag = førsteDag !== undefined && (linjer.length > 0 || svar.plan.length === 0);
  const prosjekt = new Map(samtale.prosjekter.map((p) => [p.id, p.navn]));
  const dag = new Map(samtale.dager.map((d) => [d.dato, d]));

  return NextResponse.json({
    svar: svar.svar,
    oppfølging: svar.oppfølging,
    kilde: fraModell ? "llm" : "regler",
    // Nøkkelen finnes, men modellen svarte ikke, eller taket på kall er nådd.
    aiFeilet: !fraModell && Boolean(process.env.ANTHROPIC_API_KEY),
    ukjenteTall: fraModell?.ukjenteTall ?? false,
    // Når årsmålet er utenfor rekkevidde, er et nytt prosjekt det beste tipset. Vis det én gang.
    prosjekter: svar.visProsjekter || (!samtale.kanNåMålet && meldinger.length === 1) ? samtale.ledigeProsjekter : [],
    plan:
      harForslag
        ? {
            mandag: mandagIUke(førsteDag),
            erstatter:
              erstatterUke === undefined
                ? null
                : {
                    ukenr: erstatterUke,
                    versjon: blokkVersjon(gamle),
                    timer: samtale.dager.filter((d) => d.ukenr === erstatterUke).reduce((s, d) => s + d.planlagt.reduce((x, p) => x + p.timer, 0), 0),
                  },
            linjer: linjer.map((l) => ({
              ...l,
              prosjekt: prosjekt.get(l.prosjektId)!,
              ukedag: dag.get(l.dato)!.ukedag,
              ukenr: dag.get(l.dato)!.ukenr,
            })),
            justert: endret,
            maks: samtale.kanNåMålet ? null : samtale.maksprognose,
            prognoseFør: samtale.årsprognose,
            prognoseEtter: prognoseMedPlan(kapasitet, linjer, erstatterUke === undefined ? [] : gamle),
          }
        : null,
  });
}
