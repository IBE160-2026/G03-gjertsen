// Valgfritt lag som omformulerer et allerede regelbasert hint med en
// språkmodell (Claude) — se brief.md, "AI-rolle (presisert)": en LLM skal
// KUN brukes til å gjøre hint-teksten mer naturlig, aldri til å beregne
// tallene selv. Hvis ANTHROPIC_API_KEY ikke er satt, eller kallet feiler,
// returneres malsetningen fra genererHint() uendret — appen er alltid
// kjørbar og testbar uten nøkkel eller kostnad.

const ANTHROPIC_MODEL = "claude-haiku-4-5-20251001";

/**
 * Prøver å omformulere `malsetning` til en mer naturlig, vennlig setning med
 * samme tallgrunnlag. Faller alltid tilbake til `malsetning` uendret ved
 * manglende nøkkel, nettverksfeil eller uventet svar.
 */
export async function omformulerHintMedLLM(malsetning: string): Promise<string> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return malsetning;

  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: ANTHROPIC_MODEL,
        max_tokens: 120,
        messages: [
          {
            role: "user",
            content:
              "Skriv om denne setningen til norsk konsulent-dashbord-tekst: " +
              "vennlig, kort (maks 2 setninger), men behold ALLE tall og " +
              "prosjektnavn nøyaktig som de står. Svar KUN med selve setningen, " +
              "ingen anførselstegn eller forklaring.\n\n" +
              `"${malsetning}"`,
          },
        ],
      }),
      // Ikke la en treg/hengende API-kall blokkere dashbordet unødvendig lenge.
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) return malsetning;
    const data = await res.json();
    const tekst = data?.content?.[0]?.text?.trim();
    return typeof tekst === "string" && tekst.length > 0 ? tekst : malsetning;
  } catch {
    // Nettverksfeil, timeout eller uventet svarformat -> regelbasert mal vinner.
    return malsetning;
  }
}
