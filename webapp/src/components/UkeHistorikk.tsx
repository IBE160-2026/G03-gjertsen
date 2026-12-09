"use client";

// Fakturerbare timer per uke mot ukemålet (PRD FR-1). Én serie (søyler) og
// én referanse (ukemålet, som en kort strek per uke fordi målet varierer med
// helligdager og fravær). Uker under målet får lysere søyle OG en ↓-markør
// under ukenummeret — aldri farge alene. Hover/fokus gir verktøytips; en
// skjult tabell gir samme tall til skjermlesere.

import { useState } from "react";
import { useBredde } from "./useBredde";
import { tall } from "@/lib/format";

export interface UkePunkt {
  ukenr: number;
  mandag: string;
  fakturerbare: number;
  ukemål: number;
}

const H = 180;
const TOPP = 12;
const BUNN = 28;
const VENSTRE = 32;

export function UkeHistorikk({ uker }: { uker: UkePunkt[] }) {
  const [aktiv, setAktiv] = useState<number | null>(null);
  const maks = Math.max(10, ...uker.map((u) => Math.max(u.fakturerbare, u.ukemål))) * 1.1;
  const [ref, B] = useBredde<HTMLDivElement>();
  const plotB = B - VENSTRE - 8;
  const slot = plotB / Math.max(1, uker.length);
  const søyle = Math.min(24, slot * 0.55);
  const y = (t: number) => TOPP + (H - TOPP - BUNN) * (1 - t / maks);
  const ticks = [0, maks / 2, maks].map((t) => Math.round(t / 5) * 5);

  return (
    <div>
      <div ref={ref} className="relative">
        <svg viewBox={`0 0 ${B} ${H}`} className="h-auto w-full" role="img" aria-label="Fakturerbare timer per uke mot ukemål, siste 12 uker">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={VENSTRE} x2={B - 8} y1={y(t)} y2={y(t)} stroke="var(--grid)" strokeWidth={1} />
              <text x={VENSTRE - 6} y={y(t) + 4} textAnchor="end" fontSize={11} fill="var(--text-secondary)">
                {t}
              </text>
            </g>
          ))}
          {uker.map((u, i) => {
            const x = VENSTRE + slot * i + slot / 2;
            const under = u.fakturerbare < u.ukemål;
            const topp = y(u.fakturerbare);
            const høyde = Math.max(0, y(0) - topp);
            const r = Math.min(4, høyde);
            return (
              <g
                key={u.mandag}
                tabIndex={0}
                onMouseEnter={() => setAktiv(i)}
                onMouseLeave={() => setAktiv(null)}
                onFocus={() => setAktiv(i)}
                onBlur={() => setAktiv(null)}
                aria-label={`Uke ${u.ukenr}: ${tall(u.fakturerbare, 1)} fakturerbare timer, ukemål ${tall(u.ukemål, 1)}${under ? ", under mål" : ""}`}
                className="outline-none"
              >
                {/* Treffflate større enn søylen. */}
                <rect x={x - slot / 2} y={TOPP} width={slot} height={H - TOPP - BUNN} fill="transparent" />
                {aktiv === i && (
                  <rect x={x - slot / 2 + 2} y={TOPP} width={slot - 4} height={H - TOPP - BUNN} fill="var(--grid)" opacity={0.5} />
                )}
                <path
                  d={`M${x - søyle / 2},${y(0)} V${topp + r} Q${x - søyle / 2},${topp} ${x - søyle / 2 + r},${topp} H${x + søyle / 2 - r} Q${x + søyle / 2},${topp} ${x + søyle / 2},${topp + r} V${y(0)} Z`}
                  fill={under ? "var(--seq-lys)" : "var(--progress-fill)"}
                />
                <text x={x} y={H - 12} textAnchor="middle" fontSize={11} fill="var(--text-secondary)">
                  {u.ukenr}
                </text>
                {under && (
                  <text x={x} y={H - 1} textAnchor="middle" fontSize={10} fill="var(--text-secondary)" aria-hidden="true">
                    ↓
                  </text>
                )}
              </g>
            );
          })}
          {/* Ukemålet som én prikket trappelinje over alle ukene — målet varierer
              med helligdager og fravær, så linja går i trinn mellom ukene. */}
          <path
            d={uker
              .map((u, i) => `${i === 0 ? "M" : "L"}${VENSTRE + slot * i + 3},${y(u.ukemål)} H${VENSTRE + slot * (i + 1) - 3}`)
              .join(" ")}
            fill="none"
            stroke="var(--foreground)"
            strokeWidth={2.5}
            strokeDasharray="0.1 6"
            strokeLinecap="round"
            strokeLinejoin="round"
            pointerEvents="none"
          />
        </svg>
        {aktiv !== null && (
          <div
            className="pointer-events-none absolute top-0 rounded-md border border-surface-border bg-surface-card px-2.5 py-1.5 text-xs shadow"
            style={{ left: `${((VENSTRE + slot * aktiv + slot / 2) / B) * 100}%`, transform: "translateX(-50%)" }}
          >
            <div className="font-medium">Uke {uker[aktiv].ukenr}</div>
            <div className="tabular-nums">{tall(uker[aktiv].fakturerbare, 1)} t fakturert</div>
            <div className="tabular-nums text-text-secondary">ukemål {tall(uker[aktiv].ukemål, 1)} t</div>
          </div>
        )}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-secondary">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: "var(--progress-fill)" }} /> På/over ukemål
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: "var(--seq-lys)" }} /> ↓ Under ukemål
        </span>
        <span className="inline-flex items-center gap-1.5">
          <svg width="18" height="4" aria-hidden="true"><line x1="2" x2="16" y1="2" y2="2" stroke="var(--foreground)" strokeWidth={2.5} strokeDasharray="0.1 6" strokeLinecap="round" /></svg> Ukemål
        </span>
      </div>
      <div className="sr-only">
      <table>
        <caption>Fakturerbare timer per uke</caption>
        <thead>
          <tr>
            <th>Uke</th>
            <th>Fakturert</th>
            <th>Ukemål</th>
          </tr>
        </thead>
        <tbody>
          {uker.map((u) => (
            <tr key={u.mandag}>
              <td>{u.ukenr}</td>
              <td>{tall(u.fakturerbare, 1)}</td>
              <td>{tall(u.ukemål, 1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}
