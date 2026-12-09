// Lagring av én dag fra dagsrammen (PRD FR-7). Klienten sender hele dagens
// ønskede blokker; her regnes det ut hvilke manuelle føringer som skal
// opprettes, endres og slettes. Føringer fra integrasjoner røres aldri
// (FR-8). Diffen brukes også til å skrive endringene til Tripletex (FR-23).

import { validerTimeføring } from "./validering";
import type { Project, TimeEntry } from "./types";

export interface DagBlokk {
  /** Id-en til en eksisterende føring, eller udefinert for en ny blokk. */
  id?: string;
  type: TimeEntry["type"];
  prosjektId: string | null;
  timer: number;
}

export interface DagEndringer {
  opprett: Omit<TimeEntry, "id" | "konsulentId">[];
  oppdater: { id: string; endring: Pick<TimeEntry, "type" | "prosjektId" | "timer"> }[];
  slett: string[];
}

export type DagResultat = { ok: true; endringer: DagEndringer } | { ok: false; feil: string };

export function beregnDagEndringer(
  dato: string,
  blokker: unknown,
  eksisterende: TimeEntry[],
  ctx: { asOfDate: string; prosjekter: Project[] },
): DagResultat {
  if (!Array.isArray(blokker)) return { ok: false, feil: "'blokker' må være en liste." };

  const manuelle = eksisterende.filter((e) => e.dato === dato && !e.kilde);
  const fraIntegrasjoner = eksisterende
    .filter((e) => e.dato === dato && e.kilde)
    .reduce((s, e) => s + e.timer, 0);

  const endringer: DagEndringer = { opprett: [], oppdater: [], slett: [] };
  let sum = fraIntegrasjoner;
  const beholdt = new Set<string>();
  const sett = new Set<string>();

  for (const b of blokker as DagBlokk[]) {
    // Én blokk per prosjekt/type per dag — Tripletex tillater bare én føring
    // per prosjekt og aktivitet per dag (PRD addendum A).
    const nøkkel = `${b?.type}:${b?.type === "fakturerbar" ? b?.prosjektId : ""}`;
    if (sett.has(nøkkel)) return { ok: false, feil: "Samme prosjekt kan bare ligge én gang på en dag — gjør blokken større i stedet." };
    sett.add(nøkkel);
    const v = validerTimeføring(
      { dato, type: b?.type, prosjektId: b?.prosjektId, timer: b?.timer },
      { asOfDate: ctx.asOfDate, prosjekter: ctx.prosjekter, timerFørtSammeDag: () => sum },
    );
    if (!v.ok) return v;
    if ((v.føring.timer * 2) % 1 !== 0) return { ok: false, feil: "Timer føres i halvtimer." };
    sum += v.føring.timer;

    if (b.id) {
      const gammel = manuelle.find((e) => e.id === b.id);
      if (!gammel) return { ok: false, feil: `Fant ikke føringen ${b.id} på ${dato}.` };
      beholdt.add(b.id);
      if (gammel.type !== v.føring.type || gammel.prosjektId !== v.føring.prosjektId || gammel.timer !== v.føring.timer) {
        endringer.oppdater.push({
          id: b.id,
          endring: { type: v.føring.type, prosjektId: v.føring.prosjektId, timer: v.føring.timer },
        });
      }
    } else {
      endringer.opprett.push(v.føring);
    }
  }
  endringer.slett = manuelle.filter((e) => !beholdt.has(e.id)).map((e) => e.id);
  return { ok: true, endringer };
}
