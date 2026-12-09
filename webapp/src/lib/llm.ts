// Valgfritt lag som omformulerer et allerede regelbasert hint med en
// språkmodell (Claude) — se brief.md, "AI-rolle (presisert)": en LLM skal
// KUN brukes til å gjøre hint-teksten mer naturlig, aldri til å beregne
// tallene selv. Hvis ANTHROPIC_API_KEY ikke er satt, kallet feiler, eller
// svaret har endret et tall, returneres malsetningen fra genererHint()
// uendret — appen er alltid kjørbar og testbar uten nøkkel eller kostnad.

import Anthropic from "@anthropic-ai/sdk";

// Minste og raskeste nåværende modell — nok til å omformulere to setninger.
const ANTHROPIC_MODEL = "claude-haiku-5-5";

/** Alle tall i en tekst, normalisert (komma og punktum som desimaltegn er like). */
export function tallITekst(tekst: string): string[] {
  return (tekst.match(/\d+(?:[.,]\d+)?/g) ?? []).map((t) => t.replace(",", "."));
}

/** true hvis omformuleringen inneholder hvert tall fra malsetningen. */
export function beholderAlleTall(malsetning: string, omformulert: string): boolean {
  const nye = tallITekst(omformulert);
  return tallITekst(malsetning).every((t) => nye.includes(t));
}

/**
 * Prøver å omformulere `malsetning` til en mer naturlig, vennlig setning med
 * samme tallgrunnlag. Faller alltid tilbake til `malsetning` uendret ved
 * manglende nøkkel, feil, avslag eller et svar der et tall er endret.
 */
export async function omformulerHintMedLLM(
  malsetning: string,
  klient: Pick<Anthropic, "messages"> | undefined = process.env.ANTHROPIC_API_KEY
    ? // Ikke la et tregt kall blokkere dashbordet; ingen nye forsøk — malen er reserven.
      new Anthropic({ timeout: 8_000, maxRetries: 0 })
    : undefined,
): Promise<string> {
  if (!klient) return malsetning;

  try {
    const svar = await klient.messages.create({
      model: ANTHROPIC_MODEL,
      max_tokens: 1024,
      // En kort omskriving trenger ikke resonnering.
      thinking: { type: "disabled" },
      output_config: { effort: "low" },
      system:
        "Du skriver korte tekster til et norsk dashbord for konsulenter. Behold alle tall og " +
        "prosjektnavn nøyaktig som de står — tallene er regnet ut av appen og skal ikke endres.",
      messages: [
        {
          role: "user",
          content:
            "Skriv om denne setningen så den blir vennlig og kort (maks 2 setninger). " +
            "Svar bare med selve teksten, uten anførselstegn eller forklaring.\n\n" +
            malsetning,
        },
      ],
    });

    if (svar.stop_reason !== "end_turn") return malsetning;
    const tekst = svar.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("")
      .trim();
    return tekst.length > 0 && beholderAlleTall(malsetning, tekst) ? tekst : malsetning;
  } catch {
    // Nettverksfeil, timeout, ugyldig nøkkel osv. -> regelbasert mal vinner.
    return malsetning;
  }
}
