// Demonstrerer det valgfrie LLM-laget fra brief.md ("AI-rolle (presisert)"):
// tar et allerede regelbasert hint og ber en språkmodell gjøre det mer
// naturlig. Uten ANTHROPIC_API_KEY returneres teksten uendret — ingen
// kostnad eller nøkkel kreves for å kjøre appen.
import { NextResponse } from "next/server";
import { omformulerHintMedLLM } from "@/lib/llm";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const tekst = body?.tekst;
  if (typeof tekst !== "string" || tekst.length === 0) {
    return NextResponse.json({ feil: "Mangler 'tekst'." }, { status: 400 });
  }
  const omformulert = await omformulerHintMedLLM(tekst);
  return NextResponse.json({
    tekst: omformulert,
    endret: omformulert !== tekst,
    kilde: process.env.ANTHROPIC_API_KEY ? "llm" : "mal",
  });
}
