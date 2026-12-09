// Felles hjelpere for API-rutene: innlogget bruker og tilgangssjekk.
// Hver rute som leser eller skriver en konsulents data går via disse, slik
// at tilgangsreglene i tilgang.ts håndheves på serveren (PRD FR-20).

import { NextResponse } from "next/server";
import { hentKonsulent } from "./store";
import { innloggetBruker, kanSeKonsulent } from "./tilgang";
import type { Bruker, Consultant } from "./types";

export function feil(status: number, melding: string) {
  return NextResponse.json({ feil: melding }, { status });
}

type Resultat<T> = { ok: true; verdi: T } | { ok: false; svar: NextResponse };

/** Krever en innlogget testbruker. */
export async function krevBruker(): Promise<Resultat<Bruker>> {
  const bruker = await innloggetBruker();
  if (!bruker) return { ok: false, svar: feil(401, "Du må velge en testbruker på startsiden.") };
  return { ok: true, verdi: bruker };
}

/**
 * Krever at innlogget bruker får se konsulenten (`skriv: false`), eller ER
 * konsulenten (`skriv: true`) — ledere ser, men fører aldri timer eller
 * planlegger på vegne av en konsulent (PRD FR-15).
 */
export async function krevKonsulent(
  konsulentId: string,
  { skriv }: { skriv: boolean },
): Promise<Resultat<{ bruker: Bruker; konsulent: Consultant }>> {
  const b = await krevBruker();
  if (!b.ok) return b;
  const konsulent = hentKonsulent(konsulentId);
  if (!konsulent) return { ok: false, svar: feil(404, "Fant ikke konsulenten.") };
  const lov = skriv ? b.verdi.id === konsulentId : kanSeKonsulent(b.verdi, konsulentId);
  if (!lov) return { ok: false, svar: feil(403, "Du har ikke tilgang til denne konsulenten.") };
  return { ok: true, verdi: { bruker: b.verdi, konsulent } };
}
