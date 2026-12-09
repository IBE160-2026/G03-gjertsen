// Meldinger, ledige prosjekter og bli-med-forespørsler (PRD §4.6, §4.7).
// Hver funksjon sjekker selv at brukeren har lov, slik at API-rutene bare
// trenger å sende videre resultatet.

import {
  hentAsOfDate,
  hentForespørsler,
  hentMeldinger,
  hentPorteføljer,
  hentProsjektMap,
  leggTilForespørsel,
  leggTilMelding,
  settForespørselStatus,
  settProsjektÅpent,
} from "./store";
import { gyldigeMottakere } from "./tilgang";
import type { BliMedForespørsel, Bruker, Melding, Project } from "./types";

export type Utfall<T> = { ok: true; verdi: T } | { ok: false; status: number; feil: string };
const nei = (status: number, feil: string) => ({ ok: false as const, status, feil });

function nå(): string {
  // Dato fra AS_OF_DATE (demo-"i dag"), klokkeslett fra maskinen.
  return `${hentAsOfDate()}T${new Date().toTimeString().slice(0, 8)}`;
}

/** Porteføljelederen for prosjektets portefølje, hvis noen. */
export function porteføljelederFor(prosjekt: Project): string | undefined {
  return hentPorteføljer().find((p) => p.id === prosjekt.portefoljeId)?.lederId;
}

// --- Meldinger (FR-19) ---

export function sendMelding(fra: Bruker, tilId: unknown, tekst: unknown, forespørselId?: string): Utfall<Melding> {
  if (typeof tilId !== "string" || typeof tekst !== "string" || !tekst.trim()) {
    return nei(400, "Mottaker og tekst må fylles ut.");
  }
  if (tekst.length > 2000) return nei(400, "Meldingen er for lang (maks 2000 tegn).");
  // Lov: mottakere rollen tillater, og svar til alle som har skrevet til deg.
  const harSkrevetTilMeg = hentMeldinger(fra.id).some((m) => m.fraId === tilId && m.tilId === fra.id);
  if (!gyldigeMottakere(fra).includes(tilId) && !harSkrevetTilMeg) {
    return nei(403, "Du kan ikke sende melding til denne personen.");
  }
  return { ok: true, verdi: leggTilMelding({ fraId: fra.id, tilId, tekst: tekst.trim(), sendt: nå(), lest: false, forespørselId }) };
}

// --- Ledige prosjekter (FR-16, FR-17) ---

export function åpneProsjekt(bruker: Bruker, prosjektId: string, body: unknown): Utfall<Project> {
  const prosjekt = hentProsjektMap().get(prosjektId);
  if (!prosjekt) return nei(404, "Fant ikke prosjektet.");
  if (bruker.rolle !== "porteføljeleder" || porteføljelederFor(prosjekt) !== bruker.id) {
    return nei(403, "Bare porteføljelederen for prosjektet kan merke det som ledig.");
  }
  if (!prosjekt.fakturerbar) return nei(400, "Bare fakturerbare prosjekter kan merkes som ledige.");
  const { timerPerUke, notat } = (body ?? {}) as { timerPerUke?: unknown; notat?: unknown };
  if (typeof timerPerUke !== "number" || !(timerPerUke > 0) || timerPerUke > 200) {
    return nei(400, "Oppgi hvor mange timer per uke prosjektet trenger.");
  }
  const åpen = { timerPerUke, notat: typeof notat === "string" && notat.trim() ? notat.trim().slice(0, 500) : undefined, åpnet: hentAsOfDate() };
  return { ok: true, verdi: settProsjektÅpent(prosjektId, åpen)! };
}

/** Lukker et ledig prosjekt; ventende forespørsler avslås automatisk (FR-16). */
export function lukkProsjekt(bruker: Bruker, prosjektId: string): Utfall<Project> {
  const prosjekt = hentProsjektMap().get(prosjektId);
  if (!prosjekt) return nei(404, "Fant ikke prosjektet.");
  if (bruker.rolle !== "porteføljeleder" || porteføljelederFor(prosjekt) !== bruker.id) {
    return nei(403, "Bare porteføljelederen for prosjektet kan lukke det.");
  }
  for (const f of hentForespørsler().filter((x) => x.prosjektId === prosjektId && x.status === "venter")) {
    settForespørselStatus(f.id, "avslått");
    leggTilMelding({
      fraId: bruker.id,
      tilId: f.konsulentId,
      tekst: `«${prosjekt.navn}» er ikke lenger ledig, så forespørselen din er lukket.`,
      sendt: nå(),
      lest: false,
    });
  }
  return { ok: true, verdi: settProsjektÅpent(prosjektId, null)! };
}

export function ledigeProsjekter(): Project[] {
  return [...hentProsjektMap().values()].filter((p) => p.åpen);
}

// --- Bli-med-forespørsler (FR-18) ---

export function bliMed(bruker: Bruker, prosjektId: string, hilsen: unknown): Utfall<BliMedForespørsel> {
  if (bruker.rolle !== "konsulent") return nei(403, "Bare konsulenter kan be om å bli med på et prosjekt.");
  const prosjekt = hentProsjektMap().get(prosjektId);
  if (!prosjekt?.åpen) return nei(404, "Prosjektet er ikke ledig.");
  const leder = porteføljelederFor(prosjekt);
  if (!leder) return nei(409, "Prosjektet har ingen porteføljeleder.");
  const finnes = hentForespørsler().some((f) => f.konsulentId === bruker.id && f.prosjektId === prosjektId && f.status === "venter");
  if (finnes) return nei(409, "Du har allerede en ventende forespørsel på dette prosjektet.");

  const forespørsel = leggTilForespørsel({ konsulentId: bruker.id, prosjektId, status: "venter", opprettet: nå() });
  const ekstra = typeof hilsen === "string" && hilsen.trim() ? ` «${hilsen.trim().slice(0, 500)}»` : "";
  leggTilMelding({
    fraId: bruker.id,
    tilId: leder,
    tekst: `Jeg vil gjerne bli med på «${prosjekt.navn}».${ekstra}`,
    sendt: nå(),
    lest: false,
    forespørselId: forespørsel.id,
  });
  return { ok: true, verdi: forespørsel };
}

export function svarPåForespørsel(bruker: Bruker, forespørselId: string, svar: unknown): Utfall<BliMedForespørsel> {
  if (svar !== "godta" && svar !== "avslå") return nei(400, "Svar må være «godta» eller «avslå».");
  const f = hentForespørsler().find((x) => x.id === forespørselId);
  if (!f) return nei(404, "Fant ikke forespørselen.");
  const prosjekt = hentProsjektMap().get(f.prosjektId);
  if (!prosjekt || porteføljelederFor(prosjekt) !== bruker.id) return nei(403, "Bare porteføljelederen kan svare.");
  if (f.status !== "venter") return nei(409, "Forespørselen er allerede besvart.");

  const status = svar === "godta" ? "godtatt" : "avslått";
  const oppdatert = settForespørselStatus(f.id, status)!;
  leggTilMelding({
    fraId: bruker.id,
    tilId: f.konsulentId,
    tekst:
      status === "godtatt"
        ? `Velkommen på «${prosjekt.navn}»! Prosjektet ligger nå i prosjektlista di, så du kan planlegge timer på det.`
        : `Takk for interessen for «${prosjekt.navn}» — vi har dessverre ikke plass til flere nå.`,
    sendt: nå(),
    lest: false,
  });
  return { ok: true, verdi: oppdatert };
}
