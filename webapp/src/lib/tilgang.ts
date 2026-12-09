// Roller og tilgang (PRD FR-20, §7). Ingen ekte autentisering: testbrukeren
// velges på startsiden og huskes i en cookie. Det som gjelder er at
// SERVEREN avgjør hva en bruker får se og gjøre — ikke bare hva UI-et viser.
//
// Reglene er rene funksjoner over data (testes i tests/tilgang.test.ts);
// funksjonene nederst henter dataen fra datalaget.

import { cookies } from "next/headers";
import { leggTilDagerISO } from "./calendar";
import {
  hentAsOfDate,
  hentForespørsler,
  hentKonsulenter,
  hentLedere,
  hentPlanblokker,
  hentPorteføljer,
  hentProsjektMap,
  hentTimeføringer,
} from "./store";
import type { BliMedForespørsel, Bruker, PlanBlokk, Portfolio, Project, TimeEntry } from "./types";

export const BRUKER_COOKIE = "bruker";

export interface TilgangsData {
  føringer: TimeEntry[];
  blokker: PlanBlokk[];
  forespørsler: BliMedForespørsel[];
  prosjekter: Map<string, Project>;
  porteføljer: Portfolio[];
  idag: string;
}

/**
 * Konsulentens prosjektliste (PRD Glossary: Project list): prosjekter med
 * føringer eller planblokker de siste 90 dagene (planblokker også framover),
 * pluss ledige prosjekter der bli-med-forespørselen er godtatt.
 */
export function prosjektliste(konsulentId: string, d: TilgangsData): string[] {
  const fra = leggTilDagerISO(d.idag, -90);
  const ider = new Set<string>();
  for (const e of d.føringer) {
    if (e.konsulentId === konsulentId && e.prosjektId && e.dato >= fra && e.dato <= d.idag) ider.add(e.prosjektId);
  }
  for (const b of d.blokker) {
    if (b.konsulentId === konsulentId && b.dato >= leggTilDagerISO(fra, -6)) ider.add(b.prosjektId);
  }
  for (const f of d.forespørsler) {
    if (f.konsulentId === konsulentId && f.status === "godtatt") ider.add(f.prosjektId);
  }
  return [...ider].filter((id) => d.prosjekter.has(id));
}

/** Porteføljene en konsulent hører til, via prosjektlista. */
export function konsulentensPorteføljer(konsulentId: string, d: TilgangsData): string[] {
  const ider = new Set<string>();
  for (const pid of prosjektliste(konsulentId, d)) {
    const p = d.prosjekter.get(pid)?.portefoljeId;
    if (p) ider.add(p);
  }
  return [...ider];
}

/** Hvilke konsulenter brukeren kan se (PRD FR-20). */
export function konsulenterISynsfelt(bruker: Bruker, alleKonsulentIder: string[], d: TilgangsData): string[] {
  if (bruker.rolle === "konsulent") return alleKonsulentIder.filter((id) => id === bruker.id);
  if (bruker.rolle === "daglig-leder") return alleKonsulentIder;
  const mine = new Set(d.porteføljer.filter((p) => p.lederId === bruker.id).map((p) => p.id));
  return alleKonsulentIder.filter((k) => konsulentensPorteføljer(k, d).some((p) => mine.has(p)));
}

/**
 * Hvem brukeren kan sende melding til (PRD FR-19): porteføljeleder ->
 * konsulenter i porteføljen, daglig leder -> alle konsulenter, konsulent ->
 * sine porteføljeledere og daglig leder. Svar er alltid lov (sjekkes ved sending).
 */
export function mottakereFor(bruker: Bruker, alleKonsulentIder: string[], ledere: Bruker[], d: TilgangsData): string[] {
  if (bruker.rolle !== "konsulent") return konsulenterISynsfelt(bruker, alleKonsulentIder, d);
  const mine = new Set(konsulentensPorteføljer(bruker.id, d));
  const porteføljeledere = d.porteføljer.filter((p) => mine.has(p.id)).map((p) => p.lederId);
  const dagligLedere = ledere.filter((l) => l.rolle === "daglig-leder").map((l) => l.id);
  return [...new Set([...porteføljeledere, ...dagligLedere])];
}

// --- Koblet mot datalaget ---

export function hentAlleBrukere(): Bruker[] {
  return [
    ...hentLedere().map((l) => ({ id: l.id, navn: l.navn, rolle: l.rolle })),
    ...hentKonsulenter().map((k) => ({ id: k.id, navn: k.navn, rolle: "konsulent" as const })),
  ];
}

export function finnBruker(id: string | undefined): Bruker | undefined {
  return id ? hentAlleBrukere().find((b) => b.id === id) : undefined;
}

export async function innloggetBruker(): Promise<Bruker | undefined> {
  return finnBruker((await cookies()).get(BRUKER_COOKIE)?.value);
}

export function hentTilgangsData(): TilgangsData {
  return {
    føringer: hentTimeføringer(),
    blokker: hentPlanblokker(),
    forespørsler: hentForespørsler(),
    prosjekter: hentProsjektMap(),
    porteføljer: hentPorteføljer(),
    idag: hentAsOfDate(),
  };
}

export function synligeKonsulenter(bruker: Bruker): string[] {
  return konsulenterISynsfelt(bruker, hentKonsulenter().map((k) => k.id), hentTilgangsData());
}

export function kanSeKonsulent(bruker: Bruker | undefined, konsulentId: string): boolean {
  if (!bruker) return false;
  if (bruker.rolle === "konsulent") return bruker.id === konsulentId;
  return synligeKonsulenter(bruker).includes(konsulentId);
}

export function gyldigeMottakere(bruker: Bruker): string[] {
  const ledere = hentAlleBrukere().filter((b) => b.rolle !== "konsulent");
  return mottakereFor(bruker, hentKonsulenter().map((k) => k.id), ledere, hentTilgangsData());
}

export function landingsside(bruker: Bruker): string {
  return bruker.rolle === "konsulent" ? `/konsulent/${bruker.id}` : `/leder/${bruker.id}`;
}

/** Prosjektene konsulenten kan planlegge og føre på: prosjektlista + interne prosjekter. */
export function konsulentensProsjekter(konsulentId: string): Project[] {
  const d = hentTilgangsData();
  const liste = new Set(prosjektliste(konsulentId, d));
  return [...d.prosjekter.values()].filter((p) => liste.has(p.id) || !p.fakturerbar);
}

/**
 * Konsulentens nærmeste leder: porteføljelederen for porteføljen der
 * konsulenten har ført flest timer de siste 90 dagene — eller daglig leder
 * når konsulenten ikke hører til en portefølje (PRD FR-26).
 */
export function nærmesteLeder(konsulentId: string): Bruker | undefined {
  const d = hentTilgangsData();
  const fra = leggTilDagerISO(d.idag, -90);
  const timerPerPortefølje = new Map<string, number>();
  for (const e of d.føringer) {
    if (e.konsulentId !== konsulentId || !e.prosjektId || e.dato < fra || e.dato > d.idag) continue;
    const pf = d.prosjekter.get(e.prosjektId)?.portefoljeId;
    if (pf) timerPerPortefølje.set(pf, (timerPerPortefølje.get(pf) ?? 0) + e.timer);
  }
  const størst = [...timerPerPortefølje.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const lederId = d.porteføljer.find((p) => p.id === størst)?.lederId;
  const alle = hentAlleBrukere();
  return alle.find((b) => b.id === lederId) ?? alle.find((b) => b.rolle === "daglig-leder");
}
