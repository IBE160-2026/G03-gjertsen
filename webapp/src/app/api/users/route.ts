// Lister testbrukerne appen kan "logges inn" som — se brief.md, Scope:
// "Simpel innlogging via to-tre faste testbrukere... valgt fra en liste",
// her utvidet til å liste alle 30 konsulenter + lederen, siden listen i
// seg selv erstatter ekte autentisering.
import { NextResponse } from "next/server";
import { hentKonsulenter, hentLedere } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const konsulenter = hentKonsulenter()
    .map((k) => ({ id: k.id, navn: k.navn, rolle: "konsulent" as const }))
    .sort((a, b) => a.navn.localeCompare(b.navn, "no"));
  const ledere = hentLedere().map((l) => ({ id: l.id, navn: l.navn, rolle: "leder" as const }));
  return NextResponse.json({ konsulenter, ledere });
}
