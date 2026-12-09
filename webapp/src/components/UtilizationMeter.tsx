import { tall } from "@/lib/format";
/**
 * Fremdriftslinje for faktureringsgrad mot mål. Bruker sekvensiell blå
 * (magnitude), ikke statusfargene — statusen vises separat med StatusBadge.
 * En tydelig markør viser hvor målet ligger på skalaen.
 */
export function UtilizationMeter({
  faktureringsgrad,
  mål,
}: {
  faktureringsgrad: number;
  mål: number;
}) {
  const skalaMax = Math.max(1, faktureringsgrad * 1.05, mål * 1.15);
  const fyltProsent = Math.min(100, (faktureringsgrad / skalaMax) * 100);
  const målProsent = Math.min(100, (mål / skalaMax) * 100);

  return (
    <div className="w-full">
      <div className="flex items-baseline justify-between mb-1.5">
        <span className="text-2xl font-semibold tabular-nums">
          {tall(faktureringsgrad * 100, 1)} %
        </span>
        <span className="text-sm text-text-secondary">mål: {tall(mål * 100, 0)} %</span>
      </div>
      <div
        className="relative h-3 w-full rounded-full overflow-hidden"
        style={{ backgroundColor: "var(--progress-track)" }}
        role="progressbar"
        aria-valuenow={Math.round(faktureringsgrad * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Faktureringsgrad år-til-dato"
      >
        <div
          className="absolute left-0 top-0 h-full rounded-full transition-all"
          style={{ width: `${fyltProsent}%`, backgroundColor: "var(--progress-fill)" }}
        />
        <div
          className="absolute top-0 h-full w-0.5"
          style={{ left: `${målProsent}%`, backgroundColor: "var(--foreground)", opacity: 0.6 }}
          title={`Mål: ${tall(mål * 100, 0)} %`}
        />
      </div>
    </div>
  );
}
