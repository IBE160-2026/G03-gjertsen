import { Bunntekst } from "@/components/Bunntekst";
import { Avatar, Ikon } from "@/components/Ikon";
import { tall } from "@/lib/format";
import { hentAsOfDate, hentKonsulenter, hentLedere, hentPorteføljer } from "@/lib/store";

export const dynamic = "force-dynamic";

// Startsiden er den "enkle innloggingen med faste testbrukere" (PRD FR-20):
// ingen passord, bare en liste å velge fra. Valget lagres i en cookie
// (/api/login), og serveren bestemmer hva hver rolle får se.
export default function Home() {
  const konsulenter = [...hentKonsulenter()].sort((a, b) => a.navn.localeCompare(b.navn, "no"));
  const ledere = hentLedere();
  const porteføljer = hentPorteføljer();
  const asOfDate = hentAsOfDate();

  const brukerkort = "kort flex items-center gap-3 px-4 py-3 transition hover:-translate-y-0.5 hover:border-brand hover:shadow-[var(--skygge-hev)]";

  return (
    <div className="min-h-full">
      <section className="border-b border-surface-border bg-surface-card">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[1.2fr_1fr] lg:items-center">
          <div>
            <span className="inline-flex items-center gap-2 font-semibold tracking-tight">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-brand text-white">
                <Ikon navn="logo" className="h-5 w-5" />
              </span>
              Fakturering
            </span>
            <h1 className="mt-6 text-4xl font-semibold tracking-tight sm:text-5xl">
              Se uka di. <span className="text-brand-tekst">Fyll den med arbeid du liker.</span>
            </h1>
            <p className="mt-4 max-w-xl text-lg text-text-secondary">
              Faktureringsassistenten legger seg oppå timeføringen dere allerede har. Konsulenter planlegger visuelt
              og ser tidlig når uker står tomme — ledere ser hvor det finnes ledig kapasitet.
            </p>
          </div>
          <ul className="grid gap-3 text-sm">
            {[
              { ikon: "planlegg" as const, tittel: "Visuell planlegging", tekst: "Dra prosjekter inn på uker og dager — prognosen oppdateres mens du drar." },
              { ikon: "timer" as const, tittel: "Før dagen på sekunder", tekst: "Fyll en ramme på 7,5 timer med blokker — sendes til Tripletex." },
              { ikon: "team" as const, tittel: "Innsikt for ledere", tekst: "Avvik i begge retninger og ledig kapasitet uke for uke." },
            ].map((p) => (
              <li key={p.tittel} className="flex gap-3 rounded-xl bg-surface-sunken p-4">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand-tekst">
                  <Ikon navn={p.ikon} />
                </span>
                <div>
                  <div className="font-semibold">{p.tittel}</div>
                  <div className="text-text-secondary">{p.tekst}</div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">Velg en testbruker</h2>
            <p className="text-text-secondary">Ingen passord i kursforsøket. Data vises per {asOfDate}.</p>
          </div>
        </div>

        <h3 className="overskrift-liten mb-3">Ledere</h3>
        <div className="mb-10 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {ledere.map((l) => {
            const portefølje = porteføljer.find((p) => p.lederId === l.id);
            return (
              <a key={l.id} href={`/api/login?bruker=${l.id}`} className={brukerkort}>
                <Avatar navn={l.navn} størrelse="h-10 w-10 text-sm" />
                <div className="min-w-0">
                  <div className="font-semibold">{l.navn}</div>
                  <div className="truncate text-sm text-text-secondary">
                    {l.rolle === "daglig-leder" ? "Daglig leder · hele selskapet" : `Porteføljeleder · ${portefølje?.navn ?? ""}`}
                  </div>
                </div>
              </a>
            );
          })}
        </div>

        <h3 className="overskrift-liten mb-3">Konsulenter ({konsulenter.length})</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {konsulenter.map((k) => (
            <a key={k.id} href={`/api/login?bruker=${k.id}`} className={brukerkort}>
              <Avatar navn={k.navn} />
              <div className="min-w-0">
                <div className="font-medium">{k.navn}</div>
                <div className="text-xs text-text-secondary">Konsulent · mål {tall(k.mål * 100, 0)} %</div>
              </div>
            </a>
          ))}
        </div>
        <Bunntekst />
      </main>
    </div>
  );
}
