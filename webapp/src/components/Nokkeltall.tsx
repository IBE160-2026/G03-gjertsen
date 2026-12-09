// Nøkkeltall-flis. Egen fil uten serveravhengigheter, så den kan brukes
// både i serverkomponenter og i klientkomponenter (teamoversikten).
import { Ikon, type IkonNavn } from "./Ikon";

/** Nøkkeltall-flis: etikett, stort tall og valgfri endring/forklaring. */
export function Nøkkeltall({
  etikett,
  verdi,
  under,
  ikon,
  tone = "nøytral",
}: {
  etikett: string;
  verdi: React.ReactNode;
  under?: React.ReactNode;
  ikon?: IkonNavn;
  tone?: "nøytral" | "god" | "dårlig";
}) {
  const farge = tone === "god" ? "var(--status-good)" : tone === "dårlig" ? "var(--status-critical)" : "var(--text-secondary)";
  return (
    <div className="kort p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2 text-sm text-text-secondary">
        {etikett}
        {ikon && (
          <span className="rounded-lg bg-surface-sunken p-1.5">
            <Ikon navn={ikon} className="h-4 w-4" />
          </span>
        )}
      </div>
      <div className="mt-2 text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">{verdi}</div>
      {under && (
        <div className="mt-1 text-sm font-medium" style={{ color: farge }}>
          {under}
        </div>
      )}
    </div>
  );
}
