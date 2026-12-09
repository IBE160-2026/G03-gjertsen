// Skriver timer ført i appen til Tripletex (PRD FR-23), slik at de blir
// fakturert derfra. Hver føring får sendStatus "sendt" (med Tripletex-id og
// versjon) eller "ikke-sendt" (med Tripletex sin begrunnelse) — ingenting
// forsvinner i stillhet, og "ikke sendt" kan sendes på nytt.

import { hentProsjektMap, hentTimeføringer, oppdaterTimeføring } from "../store";
import type { TimeEntry } from "../types";
import { erKobletTil, hentTripletexKlient } from "./konfig";
import { TripletexFeil, type TripletexKlient } from "./tripletex";

export interface SkriveResultat {
  sendt: number;
  ikkeSendt: { dato: string; timer: number; feil: string }[];
}

/** Finner Tripletex-prosjekt og aktivitet for en føring. Kaster TripletexFeil med forklaring. */
async function tripletexMål(
  klient: TripletexKlient,
  f: TimeEntry,
): Promise<{ projectId?: number; activityId: number }> {
  if (f.type === "fakturerbar") {
    const prosjekt = f.prosjektId ? hentProsjektMap().get(f.prosjektId) : undefined;
    if (!prosjekt) throw new TripletexFeil("Føringen mangler prosjekt.");
    const txId = prosjekt.id.startsWith("tripletex-")
      ? Number(prosjekt.id.slice("tripletex-".length))
      : (await klient.finnProsjektPåNavn(prosjekt.navn))?.id;
    if (!txId) throw new TripletexFeil(`Prosjektet «${prosjekt.navn}» finnes ikke i Tripletex.`);
    const aktivitet = await klient.finnProsjektaktivitet(txId, f.dato);
    if (!aktivitet) throw new TripletexFeil(`Fant ingen aktivitet å føre timer på for «${prosjekt.navn}».`);
    return { projectId: txId, activityId: aktivitet.id };
  }
  const aktivitet = await klient.finnGenerellAktivitet(f.type);
  if (!aktivitet) throw new TripletexFeil(`Fant ingen Tripletex-aktivitet for «${f.type}».`);
  return { activityId: aktivitet.id };
}

function feiltekst(e: unknown): string {
  return e instanceof TripletexFeil ? e.message : "Ukjent feil mot Tripletex.";
}

async function send(klient: TripletexKlient, konsulentId: string, f: TimeEntry, resultat: SkriveResultat) {
  try {
    const mål = await tripletexMål(klient, f);
    const tx = await klient.opprettFøring({ date: f.dato, hours: f.timer, ...mål });
    oppdaterTimeføring(konsulentId, f.id, {
      eksternId: String(tx.id),
      eksternVersjon: tx.version,
      sendStatus: "sendt",
      sendFeil: undefined,
    });
    resultat.sendt++;
  } catch (e) {
    oppdaterTimeføring(konsulentId, f.id, { sendStatus: "ikke-sendt", sendFeil: feiltekst(e) });
    resultat.ikkeSendt.push({ dato: f.dato, timer: f.timer, feil: feiltekst(e) });
  }
}

/**
 * Skriver endringene fra én lagret dag til Tripletex. Returnerer null når
 * konsulenten ikke er koblet til Tripletex (da finnes det ingenting å skrive).
 */
export async function skrivDagTilTripletex(
  konsulentId: string,
  endringer: { nye: TimeEntry[]; oppdaterte: string[]; slettede: TimeEntry[] },
): Promise<SkriveResultat | null> {
  const klient = hentTripletexKlient();
  if (!klient || !erKobletTil("tripletex", konsulentId)) return null;
  const resultat: SkriveResultat = { sendt: 0, ikkeSendt: [] };

  for (const gammel of endringer.slettede) {
    if (!gammel.eksternId) continue;
    try {
      await klient.slettFøring(Number(gammel.eksternId), gammel.eksternVersjon);
    } catch (e) {
      resultat.ikkeSendt.push({ dato: gammel.dato, timer: gammel.timer, feil: `Kunne ikke slette i Tripletex: ${feiltekst(e)}` });
    }
  }

  const alle = hentTimeføringer(konsulentId);
  for (const id of endringer.oppdaterte) {
    const f = alle.find((e) => e.id === id);
    if (!f) continue;
    if (f.eksternId) {
      // Prosjekt eller type kan ha endret seg, og Tripletex tillater én føring
      // per prosjekt/aktivitet/dag — derfor slett og opprett på nytt.
      try {
        await klient.slettFøring(Number(f.eksternId), f.eksternVersjon);
      } catch (e) {
        oppdaterTimeføring(konsulentId, f.id, { sendStatus: "ikke-sendt", sendFeil: feiltekst(e) });
        resultat.ikkeSendt.push({ dato: f.dato, timer: f.timer, feil: feiltekst(e) });
        continue;
      }
      oppdaterTimeføring(konsulentId, f.id, { eksternId: undefined, eksternVersjon: undefined });
    }
    await send(klient, konsulentId, { ...f, eksternId: undefined }, resultat);
  }

  for (const f of endringer.nye) await send(klient, konsulentId, f, resultat);
  return resultat;
}

/** Sender alle føringer merket "ikke sendt" på nytt. */
export async function sendIkkeSendte(konsulentId: string): Promise<SkriveResultat | null> {
  const klient = hentTripletexKlient();
  if (!klient || !erKobletTil("tripletex", konsulentId)) return null;
  const resultat: SkriveResultat = { sendt: 0, ikkeSendt: [] };
  for (const f of hentTimeføringer(konsulentId).filter((e) => e.sendStatus === "ikke-sendt" && !e.kilde)) {
    if (f.eksternId) {
      try {
        await klient.slettFøring(Number(f.eksternId), f.eksternVersjon);
      } catch {
        // Den gamle føringen kan allerede være borte — prøv å opprette likevel.
      }
    }
    await send(klient, konsulentId, { ...f, eksternId: undefined }, resultat);
  }
  return resultat;
}
