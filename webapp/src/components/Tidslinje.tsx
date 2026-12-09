"use client";

// Faktureringsgrad per måned mot mål (PRD FR-10). Én serie (2px linje med
// markører) og målet som stiplet referanselinje. Inneværende måned har hul
// markør og merkes «hittil»; måneder uten tilgjengelige timer er hull i
// linja, ikke 0 %. Hover/fokus gir verktøytips; en skjult tabell har tallene.

import { useState } from "react";
import { useBredde } from "./useBredde";
import type { Månedsgrad } from "@/lib/innsikt";
import { tall } from "@/lib/format";

const KORT = ["jan", "feb", "mar", "apr", "mai", "jun", "jul", "aug", "sep", "okt", "nov", "des"];
const H = 200;
const V = 40;
const T = 14;
const BUNN = 26;

export function MånedsTidslinje({ måneder, mål }: { måneder: Månedsgrad[]; mål: number }) {
  const [aktiv, setAktiv] = useState<number | null>(null);
  const [ref, B] = useBredde<HTMLDivElement>();
  const grader = måneder.map((m) => m.grad).filter((g): g is number => g !== null);
  const min = Math.max(0, Math.floor((Math.min(mål, ...grader) - 0.1) * 10) / 10);
  const maks = Math.min(1.2, Math.ceil((Math.max(mål, ...grader) + 0.02) * 10) / 10);
  const slot = (B - V - 12) / Math.max(1, måneder.length);
  const x = (i: number) => V + slot * i + slot / 2;
  const y = (g: number) => T + (H - T - BUNN) * (1 - (g - min) / (maks - min || 1));
  const ticks = [min, (min + maks) / 2, maks];

  // Linja brytes ved måneder uten data (null).
  const segmenter: string[] = [];
  let gjeldende = "";
  måneder.forEach((m, i) => {
    if (m.grad === null) {
      if (gjeldende) segmenter.push(gjeldende);
      gjeldende = "";
      return;
    }
    gjeldende += `${gjeldende ? "L" : "M"}${x(i)},${y(m.grad)} `;
  });
  if (gjeldende) segmenter.push(gjeldende);

  return (
    <div>
      <div ref={ref} className="relative">
        <svg viewBox={`0 0 ${B} ${H}`} className="h-auto w-full" role="img" aria-label="Faktureringsgrad per måned mot mål">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={V} x2={B - 12} y1={y(t)} y2={y(t)} stroke="var(--grid)" />
              <text x={V - 6} y={y(t) + 4} textAnchor="end" fontSize={11} fill="var(--text-secondary)">
                {Math.round(t * 100)} %
              </text>
            </g>
          ))}
          <line x1={V} x2={B - 12} y1={y(mål)} y2={y(mål)} stroke="var(--foreground)" strokeWidth={1.5} strokeDasharray="5 4" opacity={0.7} />
          <text x={B - 12} y={y(mål) - 5} textAnchor="end" fontSize={11} fill="var(--text-secondary)">
            mål {Math.round(mål * 100)} %
          </text>
          {segmenter.map((d, i) => (
            <path key={i} d={d} fill="none" stroke="var(--progress-fill)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          ))}
          {måneder.map((m, i) => (
            <g
              key={m.måned}
              tabIndex={m.grad === null ? -1 : 0}
              onMouseEnter={() => setAktiv(i)}
              onMouseLeave={() => setAktiv(null)}
              onFocus={() => setAktiv(i)}
              onBlur={() => setAktiv(null)}
              aria-label={`${KORT[i]}: ${m.grad === null ? "ingen tilgjengelige timer" : `${tall(m.grad * 100, 1)} %`}${m.ufullstendig ? ", hittil" : ""}`}
              className="outline-none"
            >
              <rect x={x(i) - slot / 2} y={T} width={slot} height={H - T - BUNN} fill="transparent" />
              {aktiv === i && <line x1={x(i)} x2={x(i)} y1={T} y2={H - BUNN} stroke="var(--grid)" strokeWidth={2} />}
              {m.grad !== null && (
                <circle
                  cx={x(i)}
                  cy={y(m.grad)}
                  r={m.ufullstendig ? 4 : 4.5}
                  fill={m.ufullstendig ? "var(--surface-card)" : "var(--progress-fill)"}
                  stroke={m.ufullstendig ? "var(--progress-fill)" : "var(--surface-card)"}
                  strokeWidth={2}
                />
              )}
              <text x={x(i)} y={H - 8} textAnchor="middle" fontSize={11} fill="var(--text-secondary)">
                {slot < 34 && i % 2 === 1 && !m.ufullstendig ? "" : KORT[Number(m.måned.slice(5)) - 1]}
                {m.ufullstendig ? "*" : ""}
              </text>
            </g>
          ))}
        </svg>
        {aktiv !== null && måneder[aktiv].grad !== null && (
          <div
            className="pointer-events-none absolute top-0 rounded-md border border-surface-border bg-surface-card px-2.5 py-1.5 text-xs shadow"
            style={{ left: `${(x(aktiv) / B) * 100}%`, transform: "translateX(-50%)" }}
          >
            <div className="font-medium capitalize">
              {KORT[Number(måneder[aktiv].måned.slice(5)) - 1]} {måneder[aktiv].ufullstendig ? "(hittil)" : ""}
            </div>
            <div className="tabular-nums">{tall((måneder[aktiv].grad ?? 0) * 100, 1)} %</div>
            <div className="tabular-nums text-text-secondary">
              {tall(måneder[aktiv].fakturerbare, 1)} av {tall(måneder[aktiv].tilgjengelige, 1)} t
            </div>
          </div>
        )}
      </div>
      <p className="mt-1 text-xs text-text-secondary">* inneværende måned, regnet fram til i dag.</p>
      <div className="sr-only">
      <table>
        <caption>Faktureringsgrad per måned</caption>
        <thead>
          <tr>
            <th>Måned</th>
            <th>Faktureringsgrad</th>
          </tr>
        </thead>
        <tbody>
          {måneder.map((m) => (
            <tr key={m.måned}>
              <td>{m.måned}</td>
              <td>{m.grad === null ? "–" : `${tall(m.grad * 100, 1)} %`}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}
