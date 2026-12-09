"use client";

// Teamoversikt (PRD §4.5, UJ-4): forventet mot faktisk per konsulent, med
// avvik i begge retninger. Avvik = faktureringsgrad − mål i prosentpoeng,
// flagget når det er større enn terskelen (5 pp, PRD Glossary: Deviation).

import { useMemo, useState } from "react";
import Link from "next/link";
import { Nøkkeltall } from "@/components/Nokkeltall";
import { Avatar } from "@/components/Ikon";
import { StatusBadge } from "@/components/StatusBadge";
import type { Consultant, UtilizationSnapshot } from "@/lib/types";
import { tall } from "@/lib/format";

export interface Rad {
  konsulent: Consultant;
  snapshot: UtilizationSnapshot;
}

export const AVVIKSTERSKEL_PP = 5;

type Filter = "alle" | "over" | "under" | "varsel";

export function avvikPP(s: UtilizationSnapshot): number {
  return (s.faktureringsgradYTD - s.mål) * 100;
}

export function LederDashboard({ lederId, team }: { lederId: string; team: Rad[] }) {
  const [filter, setFilter] = useState<Filter>("alle");
  const [synkende, setSynkende] = useState(false);

  const over = team.filter((r) => avvikPP(r.snapshot) > AVVIKSTERSKEL_PP).length;
  const under = team.filter((r) => avvikPP(r.snapshot) < -AVVIKSTERSKEL_PP).length;
  const varsel = team.filter((r) => r.snapshot.varselUtløst).length;
  const snitt = useMemo(() => {
    const f = team.reduce((s, r) => s + r.snapshot.fakturerbareTimerYTD, 0);
    const t = team.reduce((s, r) => s + r.snapshot.tilgjengeligeTimerYTD, 0);
    return t > 0 ? f / t : 0;
  }, [team]);

  const rader = useMemo(() => {
    const filtrert = team.filter((r) => {
      const a = avvikPP(r.snapshot);
      if (filter === "over") return a > AVVIKSTERSKEL_PP;
      if (filter === "under") return a < -AVVIKSTERSKEL_PP;
      if (filter === "varsel") return r.snapshot.varselUtløst;
      return true;
    });
    return [...filtrert].sort((a, b) => (synkende ? -1 : 1) * (avvikPP(a.snapshot) - avvikPP(b.snapshot)));
  }, [team, filter, synkende]);

  const FILTRE: { f: Filter; tekst: string }[] = [
    { f: "alle", tekst: `Alle (${team.length})` },
    { f: "under", tekst: `▼ Under mål (${under})` },
    { f: "over", tekst: `▲ Over mål (${over})` },
    { f: "varsel", tekst: `Varsel for kommende periode (${varsel})` },
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Nøkkeltall etikett="Samlet faktureringsgrad" ikon="innsikt" verdi={`${tall(snitt * 100, 1)} %`} under={`${team.length} konsulenter`} />
        <Nøkkeltall etikett="Under mål" ikon="advarsel" verdi={under} under={`▼ mer enn ${AVVIKSTERSKEL_PP} pp under`} tone={under > 0 ? "dårlig" : "nøytral"} />
        <Nøkkeltall etikett="Over mål" ikon="sjekk" verdi={over} under={`▲ mer enn ${AVVIKSTERSKEL_PP} pp over`} tone={over > 0 ? "god" : "nøytral"} />
        <Nøkkeltall etikett="Med varsel" ikon="planlegg" verdi={varsel} under="for kommende periode" />
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter">
        {FILTRE.map(({ f, tekst }) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            aria-pressed={filter === f}
            className={`rounded-full px-3 py-1 text-sm font-medium transition ${
              filter === f ? "bg-foreground text-background" : "border border-surface-border text-text-secondary hover:bg-surface-card"
            }`}
          >
            {tekst}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto kort">
        <table className="w-full min-w-[760px] whitespace-nowrap text-sm">
          <thead>
            <tr className="border-b border-surface-border bg-surface-sunken text-left text-xs uppercase tracking-wide text-text-secondary">
              <th className="px-4 py-2.5">Konsulent</th>
              <th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5 text-right">Fakturert / forventet</th>
              <th className="px-4 py-2.5 text-right">Faktureringsgrad</th>
              <th className="px-4 py-2.5 text-right" aria-sort={synkende ? "descending" : "ascending"}>
                <button onClick={() => setSynkende((s) => !s)} className="hover:underline">
                  Avvik fra mål {synkende ? "↓" : "↑"}
                </button>
              </th>
              <th className="px-4 py-2.5" />
            </tr>
          </thead>
          <tbody>
            {rader.map(({ konsulent, snapshot }) => {
              const a = avvikPP(snapshot);
              const flagg = Math.abs(a) > AVVIKSTERSKEL_PP;
              return (
                <tr key={konsulent.id} className="border-b border-surface-border last:border-0">
                  <td className="px-4 py-2.5 font-medium">
                    <span className="inline-flex items-center gap-2.5">
                      <Avatar navn={konsulent.navn} størrelse="h-7 w-7 text-[11px]" />
                      {konsulent.navn}
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    <StatusBadge severity={snapshot.severity} />
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">
                    {tall(snapshot.fakturerbareTimerYTD, 0)} / {tall(snapshot.forventetFakturerbareTimerYTD, 0)} t
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">
                    {tall(snapshot.faktureringsgradYTD * 100, 1)} %{" "}
                    <span className="text-text-secondary">(mål {tall(snapshot.mål * 100, 0)} %)</span>
                  </td>
                  <td className={`px-4 py-2.5 text-right tabular-nums ${flagg ? "font-semibold" : "text-text-secondary"}`}>
                    {a >= 0 ? "▲ +" : "▼ "}
                    {tall(a, 1)} pp{flagg ? (a > 0 ? " — avvik over" : " — avvik under") : ""}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <Link href={`/leder/${lederId}/konsulent/${konsulent.id}`} className="lenke mr-3">
                      Detaljer
                    </Link>
                    <Link href={`/leder/${lederId}/meldinger?med=${konsulent.id}`} className="lenke">
                      Melding
                    </Link>
                  </td>
                </tr>
              );
            })}
            {rader.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-text-secondary">
                  Ingen konsulenter i dette utvalget.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

