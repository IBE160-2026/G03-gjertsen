"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { StatusBadge } from "@/components/StatusBadge";
import type { Consultant, UtilizationSnapshot } from "@/lib/types";

interface Rad {
  konsulent: Consultant;
  snapshot: UtilizationSnapshot;
}

const SEVERITY_ORDER: Record<UtilizationSnapshot["severity"], number> = {
  critical: 0,
  warning: 1,
  good: 2,
};

type Filter = "alle" | UtilizationSnapshot["severity"];

export function LederDashboard({ lederId, team }: { lederId: string; team: Rad[] }) {
  const [filter, setFilter] = useState<Filter>("alle");

  const antall = useMemo(() => {
    return {
      good: team.filter((r) => r.snapshot.severity === "good").length,
      warning: team.filter((r) => r.snapshot.severity === "warning").length,
      critical: team.filter((r) => r.snapshot.severity === "critical").length,
    };
  }, [team]);

  const snittFaktureringsgrad = useMemo(() => {
    if (team.length === 0) return 0;
    return team.reduce((s, r) => s + r.snapshot.faktureringsgradYTD, 0) / team.length;
  }, [team]);

  const rader = useMemo(() => {
    const filtrert = filter === "alle" ? team : team.filter((r) => r.snapshot.severity === filter);
    return [...filtrert].sort((a, b) => {
      const sevDiff = SEVERITY_ORDER[a.snapshot.severity] - SEVERITY_ORDER[b.snapshot.severity];
      if (sevDiff !== 0) return sevDiff;
      return b.snapshot.etterslepTimer - a.snapshot.etterslepTimer;
    });
  }, [team, filter]);

  return (
    <div className="space-y-5">
      {/* Stat-fliser */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile label="Team-snitt" verdi={`${(snittFaktureringsgrad * 100).toFixed(1)} %`} />
        <StatTile label="På mål" verdi={antall.good} farge="var(--status-good)" />
        <StatTile label="Varsel" verdi={antall.warning} farge="var(--status-warning)" />
        <StatTile label="Kritisk" verdi={antall.critical} farge="var(--status-critical)" />
      </div>

      {/* Filter — endrer ikke statusfargene, bare hvilke rader som vises */}
      <div className="flex gap-2">
        {(["alle", "critical", "warning", "good"] as Filter[]).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`rounded-full px-3 py-1 text-sm font-medium transition ${
              filter === f
                ? "bg-foreground text-background"
                : "border border-surface-border text-text-secondary hover:bg-surface-card"
            }`}
          >
            {f === "alle" ? "Alle" : f === "critical" ? "Kritisk" : f === "warning" ? "Varsel" : "På mål"}
          </button>
        ))}
      </div>

      {/* Tabell */}
      <div className="overflow-x-auto rounded-xl border border-surface-border bg-surface-card shadow-sm">
        <table className="w-full min-w-[640px] text-sm whitespace-nowrap">
          <thead>
            <tr className="border-b border-surface-border text-left text-text-secondary">
              <th className="px-4 py-2.5">Konsulent</th>
              <th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5 text-right">Faktureringsgrad</th>
              <th className="px-4 py-2.5 text-right">Mål</th>
              <th className="px-4 py-2.5 text-right">Etterslep (kommende mnd.)</th>
              <th className="px-4 py-2.5" />
            </tr>
          </thead>
          <tbody>
            {rader.map(({ konsulent, snapshot }) => (
              <tr key={konsulent.id} className="border-b border-surface-border last:border-0">
                <td className="px-4 py-2.5 font-medium">{konsulent.navn}</td>
                <td className="px-4 py-2.5">
                  <StatusBadge severity={snapshot.severity} />
                </td>
                <td className="px-4 py-2.5 text-right tabular-nums">
                  {(snapshot.faktureringsgradYTD * 100).toFixed(1)} %
                </td>
                <td className="px-4 py-2.5 text-right tabular-nums text-text-secondary">
                  {(snapshot.mål * 100).toFixed(0)} %
                </td>
                <td className="px-4 py-2.5 text-right tabular-nums">
                  {snapshot.etterslepTimer > 0 ? `${snapshot.etterslepTimer.toFixed(1)} t` : "—"}
                </td>
                <td className="px-4 py-2.5 text-right">
                  <Link
                    href={`/leder/${lederId}/konsulent/${konsulent.id}`}
                    className="text-sm hover:underline"
                    style={{ color: "var(--progress-fill)" }}
                  >
                    Se detaljer
                  </Link>
                </td>
              </tr>
            ))}
            {rader.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-text-secondary">
                  Ingen konsulenter i denne kategorien.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StatTile({ label, verdi, farge }: { label: string; verdi: string | number; farge?: string }) {
  return (
    <div className="rounded-xl border border-surface-border bg-surface-card p-4 shadow-sm">
      <div className="text-xs font-medium uppercase tracking-wide text-text-secondary">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums" style={farge ? { color: farge } : undefined}>
        {verdi}
      </div>
    </div>
  );
}
