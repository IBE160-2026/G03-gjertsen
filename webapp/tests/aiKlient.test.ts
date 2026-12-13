import { describe, expect, it } from "vitest";
import { tellKall, type Forbruk } from "../src/lib/aiKlient";

const start = Date.parse("2026-12-14T10:00:00Z");
const tomt = (): Forbruk => ({ dag: "", iDag: 0, sisteMinutt: [] });

describe("tak på AI-kall", () => {
  it("stopper etter 15 kall på ett minutt, og åpner igjen etterpå", () => {
    const f = tomt();
    for (let i = 0; i < 15; i++) expect(tellKall(f, start + i, 300)).toBe(true);
    expect(tellKall(f, start + 100, 300)).toBe(false);
    expect(tellKall(f, start + 61_000, 300)).toBe(true);
  });

  it("stopper ved dagstaket, og nullstilles neste dag", () => {
    const f = tomt();
    expect(tellKall(f, start, 1)).toBe(true);
    expect(tellKall(f, start + 120_000, 1)).toBe(false);
    expect(tellKall(f, start + 86_400_000, 1)).toBe(true);
  });
});
