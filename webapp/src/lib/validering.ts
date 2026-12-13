// Validering av en manuell timeføring. Ligger utenfor API-ruten slik at
// reglene kan enhetstestes direkte (tests/validering.test.ts).

import { erGyldigISODato, leggTilDagerISO } from "./calendar";
import type { Project, TimeEntry, TimeEntryType } from "./types";

export const GYLDIGE_TYPER: TimeEntryType[] = ["fakturerbar", "internt", "ferie", "sykdom"];

export interface ValideringsKontekst {
  /** "I dag" for beregningene — føringer etter denne datoen ville ikke telt med. */
  asOfDate: string;
  prosjekter: Project[];
  /** Sum timer konsulenten allerede har ført på samme dato. */
  timerFørtSammeDag: (dato: string) => number;
}

export type ValideringsResultat =
  | { ok: true; føring: Omit<TimeEntry, "id" | "konsulentId"> }
  | { ok: false; feil: string };

export function validerTimeføring(body: unknown, ctx: ValideringsKontekst): ValideringsResultat {
  if (!body || typeof body !== "object") return { ok: false, feil: "Ugyldig forespørsel." };
  const { dato, prosjektId, timer, type } = body as {
    dato?: unknown;
    prosjektId?: unknown;
    timer?: unknown;
    type?: unknown;
  };

  if (typeof dato !== "string" || !erGyldigISODato(dato)) {
    return { ok: false, feil: "Dato må være en gyldig dato på formen YYYY-MM-DD." };
  }
  if (dato > ctx.asOfDate) {
    return { ok: false, feil: `Du kan ikke føre timer fram i tid (etter ${ctx.asOfDate}).` };
  }
  if (dato.slice(0, 4) !== ctx.asOfDate.slice(0, 4)) {
    return { ok: false, feil: `Dato må være i inneværende år (${ctx.asOfDate.slice(0, 4)}).` };
  }
  if (typeof timer !== "number" || !Number.isFinite(timer) || timer <= 0 || timer > 24) {
    return { ok: false, feil: "Timer må være et tall mellom 0 og 24." };
  }
  const alleredeFørt = ctx.timerFørtSammeDag(dato);
  if (alleredeFørt + timer > 24) {
    return {
      ok: false,
      feil: `Du har allerede ført ${alleredeFørt} timer ${dato} — maks 24 timer per dag.`,
    };
  }
  if (typeof type !== "string" || !GYLDIGE_TYPER.includes(type as TimeEntryType)) {
    return { ok: false, feil: `Type må være en av: ${GYLDIGE_TYPER.join(", ")}.` };
  }

  if (type === "fakturerbar") {
    if (typeof prosjektId !== "string" || !prosjektId) {
      return { ok: false, feil: "Fakturerbare timer må ha et valgt prosjekt." };
    }
    const prosjekt = ctx.prosjekter.find((p) => p.id === prosjektId);
    if (!prosjekt) return { ok: false, feil: `Ukjent prosjekt: ${prosjektId}` };
    if (!prosjekt.fakturerbar) {
      return { ok: false, feil: `${prosjekt.navn} er ikke et fakturerbart prosjekt.` };
    }
  }

  return {
    ok: true,
    føring: {
      dato,
      prosjektId: type === "fakturerbar" ? (prosjektId as string) : null,
      timer,
      type: type as TimeEntryType,
    },
  };
}

export interface PlanblokkKontekst {
  /** "I dag" — planblokker kan ikke ligge i fortiden. */
  idag: string;
  /** Prosjekter konsulenten kan planlegge på. */
  tillatteProsjekter: Project[];
  /** Tilgjengelige timer på en dag (0 for helg, helligdag og fulle fraværsdager). */
  tilgjengeligPåDag: (dato: string) => number;
}

export type PlanblokkResultat =
  | { ok: true; blokk: { prosjektId: string; omfang: "uke" | "dag"; dato: string; timer: number } }
  | { ok: false; feil: string };

/** Regler for en planblokk (PRD FR-4). */
export function validerPlanblokk(body: unknown, ctx: PlanblokkKontekst): PlanblokkResultat {
  if (!body || typeof body !== "object") return { ok: false, feil: "Ugyldig forespørsel." };
  const { prosjektId, omfang, dato, timer } = body as Record<string, unknown>;

  if (omfang !== "uke" && omfang !== "dag") return { ok: false, feil: "Omfang må være «uke» eller «dag»." };
  if (typeof dato !== "string" || !erGyldigISODato(dato)) return { ok: false, feil: "Ugyldig dato." };
  if (typeof prosjektId !== "string" || !ctx.tillatteProsjekter.some((p) => p.id === prosjektId)) {
    return { ok: false, feil: "Ukjent prosjekt." };
  }
  if (typeof timer !== "number" || !Number.isFinite(timer) || timer <= 0 || (timer * 2) % 1 !== 0) {
    return { ok: false, feil: "Timer må være et positivt tall i halvtimer (0,5, 1, 1,5 …)." };
  }

  if (omfang === "uke") {
    const ukedag = (new Date(`${dato}T00:00:00`).getDay() + 6) % 7;
    if (ukedag !== 0) return { ok: false, feil: "En ukeblokk må starte på en mandag." };
    const søndag = leggTilDagerISO(dato, 6);
    if (søndag < ctx.idag) return { ok: false, feil: "Du kan ikke planlegge i en uke som er passert." };
    const dager = [0, 1, 2, 3, 4, 5, 6].map((n) => leggTilDagerISO(dato, n));
    if (!dager.some((d) => d >= ctx.idag && ctx.tilgjengeligPåDag(d) > 0)) {
      return { ok: false, feil: "Uka har ingen arbeidstid igjen å planlegge." };
    }
    if (timer > 60) return { ok: false, feil: "Maks 60 timer på en ukeblokk." };
  } else {
    if (dato < ctx.idag) return { ok: false, feil: "Du kan ikke planlegge på en dag som er passert." };
    if (ctx.tilgjengeligPåDag(dato) <= 0) {
      return { ok: false, feil: "Dagen har ingen tilgjengelige timer (helg, helligdag eller fravær)." };
    }
    if (timer > 24) return { ok: false, feil: "Maks 24 timer på en dag." };
  }
  return { ok: true, blokk: { prosjektId, omfang, dato, timer } };
}
