// Klient for Clockify sin REST-API (https://docs.clockify.me/). Henter
// timeføringene til eieren av CLOCKIFY_API_KEY og oversetter dem til appens
// TimeEntry-modell. Selve lagringen skjer i lib/sync.ts + store.ts, slik at
// denne fila kan testes uten nettverk (fetch sendes inn) og uten datalag.

import { leggTilDagerISO, tilISODato } from "../calendar";
import type { Project, TimeEntry } from "../types";

const BASE_URL = "https://api.clockify.me/api/v1";
const SIDESTØRRELSE = 200;
/** Vern mot evig løkke hvis API-et skulle oppføre seg uventet. */
const MAKS_SIDER = 50;

export const UTEN_PROSJEKT_ID = "clockify-uten-prosjekt";

/** Feil som er trygge å vise til brukeren (ingen nøkkel eller rådata i teksten). */
export class ClockifyFeil extends Error {}

export interface ClockifyProsjekt {
  id: string;
  name: string;
  clientName?: string | null;
}

export interface ClockifyFøring {
  id: string;
  billable: boolean;
  projectId: string | null;
  /** Følger med når føringene hentes med hydrated=true. */
  project?: ClockifyProsjekt | null;
  timeInterval: { start: string; end: string | null };
}

type FetchFn = typeof fetch;

export function clockifyErKonfigurert(): boolean {
  return Boolean(process.env.CLOCKIFY_API_KEY?.trim());
}

/** Lokal midnatt for en ISO-dato, på formatet Clockify forventer (UTC, uten millisekunder). */
function tilClockifyTid(iso: string): string {
  return new Date(`${iso}T00:00:00`).toISOString().replace(/\.\d{3}Z$/, "Z");
}

async function hentJSON<T>(sti: string, apiKey: string, fetchFn: FetchFn): Promise<T> {
  let res: Response;
  try {
    res = await fetchFn(`${BASE_URL}${sti}`, {
      headers: { "X-Api-Key": apiKey },
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new ClockifyFeil("Fikk ikke kontakt med Clockify. Sjekk nettverkstilgangen.");
  }
  if (res.status === 401 || res.status === 403) {
    throw new ClockifyFeil("Clockify avviste API-nøkkelen. Sjekk CLOCKIFY_API_KEY i .env.local.");
  }
  if (!res.ok) {
    throw new ClockifyFeil(`Clockify svarte med feil (HTTP ${res.status}).`);
  }
  return (await res.json()) as T;
}

/**
 * Henter alle avsluttede timeføringer for API-nøkkelens eier i perioden
 * [fra, til] (lokale datoer, begge inklusive). Arbeidsområdet er brukerens
 * aktive, med mindre CLOCKIFY_WORKSPACE_ID er satt.
 */
export async function hentClockifyFøringer({
  fra,
  til,
  apiKey = process.env.CLOCKIFY_API_KEY?.trim() ?? "",
  workspaceId = process.env.CLOCKIFY_WORKSPACE_ID?.trim(),
  fetchFn = fetch,
}: {
  fra: string;
  til: string;
  apiKey?: string;
  workspaceId?: string;
  fetchFn?: FetchFn;
}): Promise<ClockifyFøring[]> {
  if (!apiKey) throw new ClockifyFeil("CLOCKIFY_API_KEY er ikke satt.");

  const bruker = await hentJSON<{ id: string; activeWorkspace: string }>("/user", apiKey, fetchFn);
  const ws = workspaceId || bruker.activeWorkspace;

  const params = new URLSearchParams({
    start: tilClockifyTid(fra),
    end: tilClockifyTid(leggTilDagerISO(til, 1)),
    hydrated: "true",
    "page-size": String(SIDESTØRRELSE),
  });

  const alle: ClockifyFøring[] = [];
  for (let side = 1; side <= MAKS_SIDER; side++) {
    params.set("page", String(side));
    const sideData = await hentJSON<ClockifyFøring[]>(
      `/workspaces/${ws}/user/${bruker.id}/time-entries?${params}`,
      apiKey,
      fetchFn,
    );
    alle.push(...sideData);
    if (sideData.length < SIDESTØRRELSE) break;
  }
  return alle;
}

export type EksternFøring = Omit<TimeEntry, "id" | "konsulentId" | "kilde">;

/**
 * Oversetter Clockify-føringer til appens modell:
 * - fakturerbar (billable) -> "fakturerbar", ellers "internt"
 * - Clockify-prosjekter matches på navn mot appens prosjekter; ukjente
 *   prosjekter returneres i `nyeProsjekter` slik at de kan opprettes
 * - føringer som fortsatt pågår (timeren går, end = null) hoppes over
 * Datoen er føringens lokale startdato.
 */
export function clockifyTilTimeføringer(
  føringer: ClockifyFøring[],
  eksisterendeProsjekter: Project[],
): { føringer: EksternFøring[]; nyeProsjekter: Project[] } {
  const prosjektPåNavn = new Map(
    eksisterendeProsjekter.map((p) => [p.navn.trim().toLowerCase(), p.id]),
  );
  const nyeProsjekter = new Map<string, Project>();

  function prosjektIdFor(p: ClockifyProsjekt | null | undefined): string {
    if (!p) {
      if (!eksisterendeProsjekter.some((e) => e.id === UTEN_PROSJEKT_ID)) {
        nyeProsjekter.set(UTEN_PROSJEKT_ID, {
          id: UTEN_PROSJEKT_ID,
          navn: "Clockify (uten prosjekt)",
          kunde: "Clockify",
          fakturerbar: true,
          portefoljeId: null,
        });
      }
      return UTEN_PROSJEKT_ID;
    }
    const lokal = prosjektPåNavn.get(p.name.trim().toLowerCase());
    if (lokal) return lokal;
    const id = `clockify-${p.id}`;
    if (!eksisterendeProsjekter.some((e) => e.id === id)) {
      nyeProsjekter.set(id, {
        id,
        navn: p.name,
        kunde: p.clientName || "Clockify",
        fakturerbar: true,
        portefoljeId: null,
      });
    }
    return id;
  }

  const resultat: EksternFøring[] = [];
  for (const f of føringer) {
    if (!f.timeInterval.end) continue;
    const start = new Date(f.timeInterval.start);
    const slutt = new Date(f.timeInterval.end);
    const timer = Math.round(((slutt.getTime() - start.getTime()) / 3_600_000) * 100) / 100;
    if (!(timer > 0)) continue;

    resultat.push({
      eksternId: f.id,
      dato: tilISODato(start),
      timer,
      type: f.billable ? "fakturerbar" : "internt",
      prosjektId: f.billable ? prosjektIdFor(f.project) : null,
    });
  }
  return { føringer: resultat, nyeProsjekter: [...nyeProsjekter.values()] };
}
