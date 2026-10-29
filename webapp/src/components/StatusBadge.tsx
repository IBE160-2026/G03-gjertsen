import type { UtilizationSnapshot } from "@/lib/types";

const OPPSETT: Record<
  UtilizationSnapshot["severity"],
  { farge: string; tekst: string; ikon: string }
> = {
  good: { farge: "var(--status-good)", tekst: "På mål", ikon: "✓" },
  warning: { farge: "var(--status-warning)", tekst: "Varsel", ikon: "!" },
  critical: { farge: "var(--status-critical)", tekst: "Kritisk", ikon: "‼" },
};

/**
 * Statusmerke: alltid ikon + tekst, aldri farge alene (se dataviz-skillen,
 * "status colors are reserved" / "never color alone").
 */
export function StatusBadge({ severity }: { severity: UtilizationSnapshot["severity"] }) {
  const { farge, tekst, ikon } = OPPSETT[severity];
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium"
      style={{ backgroundColor: `${farge}1a`, color: farge }}
    >
      <span aria-hidden="true" className="font-bold">
        {ikon}
      </span>
      {tekst}
    </span>
  );
}
