// "Innlogging" med testbruker (PRD FR-20): ingen passord, bare et valg på
// startsiden. Brukeren huskes i en httpOnly-cookie som serveren bruker til
// tilgangssjekk på alle sider og API-ruter.
import type { NextRequest } from "next/server";
import { omdiriger } from "@/lib/omdiriger";
import { BRUKER_COOKIE, finnBruker, landingsside } from "@/lib/tilgang";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const bruker = finnBruker(req.nextUrl.searchParams.get("bruker") ?? undefined);
  if (!bruker) return omdiriger("/");

  const svar = omdiriger(landingsside(bruker));
  svar.cookies.set(BRUKER_COOKIE, bruker.id, { httpOnly: true, sameSite: "lax", path: "/" });
  return svar;
}
