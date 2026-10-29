import Link from "next/link";
import { hentKonsulenter, hentLedere, hentMeta } from "@/lib/store";

export const dynamic = "force-dynamic";

// Startsiden er den "enkle innloggingen med faste testbrukere" fra
// brief.md (Scope / Who This Serves): ingen passord, bare en liste å velge
// fra — konsulenten ser kun seg selv, lederen ser hele teamet.
export default function Home() {
  const konsulenter = [...hentKonsulenter()].sort((a, b) => a.navn.localeCompare(b.navn, "no"));
  const ledere = hentLedere();
  const { asOfDate } = hentMeta();

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:py-14">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold">Faktureringsassistent</h1>
        <p className="mt-2 text-text-secondary">
          Velg hvem du vil logge inn som. Dette er en enkel testbruker-velger for
          kursforsøket (ingen passord) — se product brief, Scope. Data vises per{" "}
          <strong>{asOfDate}</strong>.
        </p>
      </header>

      <section className="mb-8">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Leder
        </h2>
        <div className="flex flex-wrap gap-3">
          {ledere.map((l) => (
            <Link
              key={l.id}
              href={`/leder/${l.id}`}
              className="rounded-lg border border-surface-border bg-surface-card px-4 py-3 text-sm font-medium shadow-sm transition hover:border-progress-fill hover:shadow"
            >
              {l.navn}
              <span className="ml-2 text-text-secondary">— leder-dashbord</span>
            </Link>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Konsulenter ({konsulenter.length})
        </h2>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
          {konsulenter.map((k) => (
            <Link
              key={k.id}
              href={`/konsulent/${k.id}`}
              className="rounded-lg border border-surface-border bg-surface-card px-3 py-2.5 text-sm shadow-sm transition hover:border-progress-fill hover:shadow"
            >
              {k.navn}
              {k.mål !== 0.8 && (
                <span className="ml-2 text-xs text-text-secondary">
                  (mål {(k.mål * 100).toFixed(0)} %)
                </span>
              )}
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
