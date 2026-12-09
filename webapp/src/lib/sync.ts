// Kobler eksterne timekilder (Clockify, Tripletex) til datalaget: henter
// føringene for inneværende år fram til asOfDate og speiler dem inn for den
// koblede konsulenten. Bare denne perioden synkroniseres, fordi det er den
// som teller i faktureringsgraden (se domain.ts).

import { clockifyTilTimeføringer, hentClockifyFøringer, type EksternFøring } from "./integrasjoner/clockify";
import { tripletexTilTimeføringer, type TripletexKlient } from "./integrasjoner/tripletex";
import {
  hentAsOfDate,
  hentProsjekter,
  sikreProsjekt,
  synkroniserEksterneTimeføringer,
  type SynkResultat,
} from "./store";
import type { Project, TimeKilde } from "./types";

export interface EksternSynkResultat extends SynkResultat {
  hentet: number;
  fra: string;
  til: string;
  nyeProsjekter: string[];
}

function lagre(
  konsulentId: string,
  kilde: TimeKilde,
  fra: string,
  til: string,
  { føringer, nyeProsjekter }: { føringer: EksternFøring[]; nyeProsjekter: Project[] },
): EksternSynkResultat {
  for (const p of nyeProsjekter) sikreProsjekt(p);
  // Kildene filtrerer på sine egne tidssoner; dobbeltsjekk mot lokale datoer.
  const iPerioden = føringer.filter((f) => f.dato >= fra && f.dato <= til);
  const resultat = synkroniserEksterneTimeføringer(konsulentId, kilde, fra, til, iPerioden);
  return { ...resultat, hentet: iPerioden.length, fra, til, nyeProsjekter: nyeProsjekter.map((p) => p.navn) };
}

function periode() {
  const til = hentAsOfDate();
  return { fra: `${til.slice(0, 4)}-01-01`, til };
}

export async function synkroniserFraClockify(
  konsulentId: string,
  fetchFn: typeof fetch = fetch,
): Promise<EksternSynkResultat> {
  const { fra, til } = periode();
  const rå = await hentClockifyFøringer({ fra, til, fetchFn });
  return lagre(konsulentId, "clockify", fra, til, clockifyTilTimeføringer(rå, hentProsjekter()));
}

export async function synkroniserFraTripletex(konsulentId: string, klient: TripletexKlient): Promise<EksternSynkResultat> {
  const { fra, til } = periode();
  const rå = await klient.hentFøringer(fra, til);
  return lagre(konsulentId, "tripletex", fra, til, tripletexTilTimeføringer(rå, hentProsjekter()));
}
