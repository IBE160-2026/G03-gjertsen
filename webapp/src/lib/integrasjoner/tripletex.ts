// Klient for Tripletex API 2.0 (PRD FR-22, FR-23). Endepunktene og feltene
// er hentet fra OpenAPI-spesifikasjonen (api-test.tripletex.tech/v2/openapi.json,
// versjon 2.75.24) — se PRD addendum.md, del A.
//
// Innlogging: consumerToken + employeeToken -> sesjonstoken
// (PUT /token/session/:create), deretter HTTP Basic med brukernavn "0"
// (eget firma) og sesjonstokenet som passord. fetch sendes inn, slik at
// klienten kan testes uten nettverk (tests/tripletex.test.ts).

import { leggTilDagerISO, tilISODato } from "../calendar";
import type { Project, TimeEntry } from "../types";
import type { EksternFøring } from "./clockify";

export const STANDARD_BASE_URL = "https://api-test.tripletex.tech/v2";
const SIDESTØRRELSE = 1000;
const MAKS_SIDER = 50;

/** Feil som er trygge å vise til brukeren (ingen tokens i teksten). */
export class TripletexFeil extends Error {
  constructor(
    melding: string,
    readonly status?: number,
  ) {
    super(melding);
  }
}

export interface TripletexKonfig {
  baseUrl: string;
  consumerToken: string;
  employeeToken: string;
}

export function tripletexKonfigFraMiljø(): TripletexKonfig | undefined {
  const consumerToken = process.env.TRIPLETEX_CONSUMER_TOKEN?.trim();
  const employeeToken = process.env.TRIPLETEX_EMPLOYEE_TOKEN?.trim();
  if (!consumerToken || !employeeToken) return undefined;
  return { baseUrl: process.env.TRIPLETEX_BASE_URL?.trim() || STANDARD_BASE_URL, consumerToken, employeeToken };
}

interface TxRef {
  id: number;
  name?: string;
}

export interface TxFøring {
  id: number;
  version: number;
  date: string;
  hours: number;
  chargeable?: boolean;
  comment?: string;
  project?: (TxRef & { customer?: { name?: string } | null }) | null;
  activity?: (TxRef & { isChargeable?: boolean }) | null;
}

type FetchFn = typeof fetch;

export class TripletexKlient {
  private sesjon?: { token: string; utløper: string };
  private ansattId?: number;

  constructor(
    private readonly konfig: TripletexKonfig,
    private readonly fetchFn: FetchFn = fetch,
  ) {}

  private async sesjonstoken(): Promise<string> {
    const idag = tilISODato(new Date());
    if (this.sesjon && this.sesjon.utløper > idag) return this.sesjon.token;
    const utløper = leggTilDagerISO(idag, 1);
    const q = new URLSearchParams({
      consumerToken: this.konfig.consumerToken,
      employeeToken: this.konfig.employeeToken,
      expirationDate: utløper,
    });
    const data = await this.kall<{ value: { token: string } }>(`/token/session/:create?${q}`, { method: "PUT" }, false);
    this.sesjon = { token: data.value.token, utløper };
    return data.value.token;
  }

  private async kall<T>(sti: string, init: RequestInit = {}, medSesjon = true): Promise<T> {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (medSesjon) headers.authorization = `Basic ${Buffer.from(`0:${await this.sesjonstoken()}`).toString("base64")}`;
    let res: Response;
    try {
      res = await this.fetchFn(`${this.konfig.baseUrl}${sti}`, { ...init, headers, signal: AbortSignal.timeout(15_000) });
    } catch {
      throw new TripletexFeil("Fikk ikke kontakt med Tripletex. Sjekk nettverkstilgangen.");
    }
    if (res.status === 204) return undefined as T;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401) throw new TripletexFeil("Tripletex avviste tokenene. Sjekk TRIPLETEX_CONSUMER_TOKEN og TRIPLETEX_EMPLOYEE_TOKEN.", 401);
      if (res.status === 429) throw new TripletexFeil("Tripletex sier at for mange forespørsler er sendt. Prøv igjen om litt.", 429);
      // Tripletex sin feilkonvolutt: message + validationMessages (PRD addendum A).
      const valideringer = (data?.validationMessages ?? []).map((v: { message?: string }) => v.message).filter(Boolean);
      const tekst = [data?.message, ...valideringer].filter(Boolean).join(" ");
      throw new TripletexFeil(tekst || `Tripletex svarte med feil (HTTP ${res.status}).`, res.status);
    }
    return data as T;
  }

  /** Ansatt-id-en til eieren av employeeToken. */
  async hentAnsattId(): Promise<number> {
    if (this.ansattId === undefined) {
      const data = await this.kall<{ value: { employeeId: number } }>("/token/session/>whoAmI?fields=employeeId");
      this.ansattId = data.value.employeeId;
    }
    return this.ansattId;
  }

  /** Timeføringer i [fra, til] (begge inklusive — Tripletex sin dateTo er eksklusiv). */
  async hentFøringer(fra: string, til: string): Promise<TxFøring[]> {
    const ansatt = await this.hentAnsattId();
    const alle: TxFøring[] = [];
    for (let side = 0; side < MAKS_SIDER; side++) {
      const q = new URLSearchParams({
        dateFrom: fra,
        dateTo: leggTilDagerISO(til, 1),
        employeeId: String(ansatt),
        fields: "id,version,date,hours,chargeable,comment,project(id,name,customer(name)),activity(id,name,isChargeable)",
        from: String(side * SIDESTØRRELSE),
        count: String(SIDESTØRRELSE),
      });
      const data = await this.kall<{ values: TxFøring[] }>(`/timesheet/entry?${q}`);
      alle.push(...data.values);
      if (data.values.length < SIDESTØRRELSE) break;
    }
    return alle;
  }

  async finnProsjektPåNavn(navn: string): Promise<TxRef | undefined> {
    const q = new URLSearchParams({ name: navn, isClosed: "false", fields: "id,name", count: "20" });
    const data = await this.kall<{ values: TxRef[] }>(`/project?${q}`);
    return data.values.find((p) => p.name?.trim().toLowerCase() === navn.trim().toLowerCase());
  }

  /** Første aktivitet det kan føres timer på for prosjektet, fakturerbar først. */
  async finnProsjektaktivitet(prosjektId: number, dato: string): Promise<TxRef | undefined> {
    const q = new URLSearchParams({ projectId: String(prosjektId), date: dato, fields: "id,name,isChargeable", count: "50" });
    const data = await this.kall<{ values: (TxRef & { isChargeable?: boolean })[] }>(`/activity/>forTimeSheet?${q}`);
    return data.values.find((a) => a.isChargeable) ?? data.values[0];
  }

  /** Generell aktivitet uten prosjekt: internt arbeid, eller fravær (ferie/sykdom). */
  async finnGenerellAktivitet(type: TimeEntry["type"]): Promise<TxRef | undefined> {
    const fravær = type === "ferie" || type === "sykdom";
    const q = new URLSearchParams({
      isGeneral: "true",
      isProjectActivity: "false",
      isInactive: "false",
      absence: String(fravær),
      ...(fravær ? {} : { isChargeable: "false" }),
      fields: "id,name",
      count: "100",
    });
    const data = await this.kall<{ values: TxRef[] }>(`/activity?${q}`);
    if (!fravær) return data.values[0];
    const ord = type === "ferie" ? /ferie/i : /syk/i;
    return data.values.find((a) => ord.test(a.name ?? ""));
  }

  async opprettFøring(f: { date: string; hours: number; activityId: number; projectId?: number; comment?: string }): Promise<TxFøring> {
    const ansatt = await this.hentAnsattId();
    const data = await this.kall<{ value: TxFøring }>("/timesheet/entry", {
      method: "POST",
      body: JSON.stringify({
        employee: { id: ansatt },
        activity: { id: f.activityId },
        ...(f.projectId ? { project: { id: f.projectId } } : {}),
        date: f.date,
        hours: f.hours,
        comment: f.comment ?? "Ført i Faktureringsassistent",
      }),
    });
    return data.value;
  }

  /** Endrer timer på en føring. `version` hindrer at nyere endringer i Tripletex overskrives. */
  async endreTimer(id: number, version: number, hours: number): Promise<TxFøring> {
    const data = await this.kall<{ value: TxFøring }>(`/timesheet/entry/${id}`, {
      method: "PUT",
      body: JSON.stringify({ id, version, hours }),
    });
    return data.value;
  }

  async slettFøring(id: number, version?: number): Promise<void> {
    const q = version !== undefined ? `?version=${version}` : "";
    await this.kall<void>(`/timesheet/entry/${id}${q}`, { method: "DELETE" });
  }
}

/**
 * Oversetter Tripletex-føringer til appens modell (samme form som Clockify):
 * fakturerbare timer (chargeable / aktivitet isChargeable) -> "fakturerbar"
 * på prosjektet (matchet på navn, ellers opprettet), alt annet -> "internt".
 */
export function tripletexTilTimeføringer(
  føringer: TxFøring[],
  eksisterendeProsjekter: Project[],
): { føringer: EksternFøring[]; nyeProsjekter: Project[] } {
  const påNavn = new Map(eksisterendeProsjekter.map((p) => [p.navn.trim().toLowerCase(), p.id]));
  const nyeProsjekter = new Map<string, Project>();
  const resultat: EksternFøring[] = [];

  for (const f of føringer) {
    if (!(f.hours > 0)) continue;
    const fakturerbar = Boolean(f.chargeable ?? f.activity?.isChargeable) && Boolean(f.project);
    let prosjektId: string | null = null;
    if (fakturerbar && f.project) {
      const navn = f.project.name ?? `Tripletex-prosjekt ${f.project.id}`;
      prosjektId = påNavn.get(navn.trim().toLowerCase()) ?? `tripletex-${f.project.id}`;
      if (prosjektId.startsWith("tripletex-") && !eksisterendeProsjekter.some((p) => p.id === prosjektId)) {
        nyeProsjekter.set(prosjektId, {
          id: prosjektId,
          navn,
          kunde: f.project.customer?.name || "Tripletex",
          fakturerbar: true,
          portefoljeId: null,
        });
      }
    }
    resultat.push({
      eksternId: String(f.id),
      eksternVersjon: f.version,
      dato: f.date,
      timer: f.hours,
      type: fakturerbar ? "fakturerbar" : "internt",
      prosjektId,
    });
  }
  return { føringer: resultat, nyeProsjekter: [...nyeProsjekter.values()] };
}
