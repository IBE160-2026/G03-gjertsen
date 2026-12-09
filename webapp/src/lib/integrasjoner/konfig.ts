// Hvilke integrasjoner som er slått på, og hvilken konsulent hver av dem er
// koblet til (PRD FR-21–FR-24, Glossary: Linked consultant). En nøkkel
// tilhører én person, så timer hentes og skrives bare for den konsulenten —
// aldri for den som tilfeldigvis er innlogget.

import { clockifyErKonfigurert } from "./clockify";
import { TripletexKlient, tripletexKonfigFraMiljø } from "./tripletex";
import type { TimeKilde } from "../types";

export interface IntegrasjonStatus {
  kilde: TimeKilde;
  navn: string;
  /** Nøklene er satt. */
  konfigurert: boolean;
  /** Konsulenten integrasjonen er koblet til, hvis satt. */
  kobletKonsulentId?: string;
}

export function integrasjonStatus(): IntegrasjonStatus[] {
  return [
    {
      kilde: "clockify",
      navn: "Clockify",
      konfigurert: clockifyErKonfigurert(),
      kobletKonsulentId: process.env.CLOCKIFY_KONSULENT_ID?.trim() || undefined,
    },
    {
      kilde: "tripletex",
      navn: "Tripletex",
      konfigurert: Boolean(tripletexKonfigFraMiljø()),
      kobletKonsulentId: process.env.TRIPLETEX_KONSULENT_ID?.trim() || undefined,
    },
  ];
}

/** Integrasjonene som er konfigurert OG koblet til denne konsulenten. */
export function integrasjonerFor(konsulentId: string): IntegrasjonStatus[] {
  return integrasjonStatus().filter((i) => i.konfigurert && i.kobletKonsulentId === konsulentId);
}

export function erKobletTil(kilde: TimeKilde, konsulentId: string): boolean {
  return integrasjonerFor(konsulentId).some((i) => i.kilde === kilde);
}

// Én klient per prosess, slik at sesjonstokenet gjenbrukes.
let tripletexKlient: TripletexKlient | undefined;
export function hentTripletexKlient(): TripletexKlient | undefined {
  const konfig = tripletexKonfigFraMiljø();
  if (!konfig) return undefined;
  tripletexKlient ??= new TripletexKlient(konfig);
  return tripletexKlient;
}
