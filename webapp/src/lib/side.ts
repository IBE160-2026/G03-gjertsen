// Tilgangssjekk for sider (server components). Sendes man til en side man
// ikke har tilgang til, havner man på startsiden — serveren rendrer aldri
// data utenfor brukerens synsfelt (PRD FR-20).

import { redirect } from "next/navigation";
import { hentKonsulent, hentLeder } from "./store";
import { innloggetBruker, kanSeKonsulent } from "./tilgang";
import type { Bruker, Consultant, Leader } from "./types";

/** Siden tilhører konsulenten selv — bare hen kommer inn. */
export async function krevKonsulentSide(id: string): Promise<{ bruker: Bruker; konsulent: Consultant }> {
  const bruker = await innloggetBruker();
  const konsulent = hentKonsulent(id);
  if (!bruker || !konsulent || bruker.id !== id) redirect("/");
  return { bruker, konsulent };
}

/** Siden tilhører lederen selv. */
export async function krevLederSide(id: string): Promise<{ bruker: Bruker; leder: Leader }> {
  const bruker = await innloggetBruker();
  const leder = hentLeder(id);
  if (!bruker || !leder || bruker.id !== id) redirect("/");
  return { bruker, leder };
}

/** Lederens skrivebeskyttede visning av en konsulent i synsfeltet. */
export async function krevLederKonsulentSide(
  lederId: string,
  konsulentId: string,
): Promise<{ bruker: Bruker; leder: Leader; konsulent: Consultant }> {
  const { bruker, leder } = await krevLederSide(lederId);
  const konsulent = hentKonsulent(konsulentId);
  if (!konsulent || !kanSeKonsulent(bruker, konsulentId)) redirect(`/leder/${lederId}`);
  return { bruker, leder, konsulent };
}
