// LLM-laget testet uten nøkkel og uten nettverk: språkmodellen kan bare
// omformulere teksten, aldri endre tallene (brief, "AI-rolle (presisert)").
import { describe, expect, it, vi } from "vitest";
import { beholderAlleTall, omformulerHintMedLLM } from "../src/lib/llm";

const MAL = "Du ligger 84.5 timer bak årsmålet. Hvis du legger 4.2 ekstra fakturerbar time/dag på HR-system i november, tar du igjen etterslepet.";

function klientSomSvarer(tekst: string, stop_reason = "end_turn") {
  const create = vi.fn().mockResolvedValue({ stop_reason, content: [{ type: "text", text: tekst }] });
  return { klient: { messages: { create } } as never, create };
}

describe("beholderAlleTall", () => {
  it("godtar komma og punktum som samme desimaltall", () => {
    expect(beholderAlleTall(MAL, "Du er 84,5 timer bak — legg på 4,2 timer om dagen på HR-system.")).toBe(true);
  });
  it("avviser en tekst der et tall er endret eller borte", () => {
    expect(beholderAlleTall(MAL, "Du er 85 timer bak — legg på 4,2 timer om dagen.")).toBe(false);
  });
});

describe("omformulerHintMedLLM", () => {
  it("returnerer malen uendret uten nøkkel", async () => {
    expect(await omformulerHintMedLLM(MAL, undefined)).toBe(MAL);
  });

  it("bruker omformuleringen når alle tallene er beholdt", async () => {
    const ny = "Du er 84,5 timer bak målet — 4,2 ekstra timer om dagen på HR-system i november holder.";
    const { klient, create } = klientSomSvarer(ny);
    expect(await omformulerHintMedLLM(MAL, klient)).toBe(ny);
    expect(create.mock.calls[0][0]).toMatchObject({ model: "claude-haiku-5-5", thinking: { type: "disabled" } });
  });

  it("faller tilbake til malen hvis modellen har endret et tall", async () => {
    const { klient } = klientSomSvarer("Du er rundt 85 timer bak — litt ekstra hver dag holder.");
    expect(await omformulerHintMedLLM(MAL, klient)).toBe(MAL);
  });

  it("faller tilbake ved avslag eller feil", async () => {
    expect(await omformulerHintMedLLM(MAL, klientSomSvarer("", "refusal").klient)).toBe(MAL);
    const feilende = { messages: { create: vi.fn().mockRejectedValue(new Error("nettverk")) } } as never;
    expect(await omformulerHintMedLLM(MAL, feilende)).toBe(MAL);
  });
});
