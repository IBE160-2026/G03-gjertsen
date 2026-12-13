// Det valgfrie LLM-laget fra brief.md ("AI-rolle (presisert)"): omformulerer
// den innloggede konsulentens eget regelbaserte hint. Teksten hentes på
// serveren og ikke fra nettleseren, så ruten ikke kan brukes til annet.
// Uten ANTHROPIC_API_KEY returneres hintet uendret.
import { NextResponse } from "next/server";
import { feil, krevBruker } from "@/lib/api";
import { beregnSnapshot } from "@/lib/domain";
import { omformulerHintMedLLM } from "@/lib/llm";

export const dynamic = "force-dynamic";

export async function POST() {
  const bruker = await krevBruker();
  if (!bruker.ok) return bruker.svar;
  const hint = beregnSnapshot(bruker.verdi.id)?.hint;
  if (!hint) return feil(403, "Bare konsulenter har et hint.");

  const omformulert = await omformulerHintMedLLM(hint);
  return NextResponse.json({
    tekst: omformulert,
    endret: omformulert !== hint,
    kilde: omformulert !== hint ? "llm" : "mal",
  });
}
