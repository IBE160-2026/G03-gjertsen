// Felles ramme for innloggede sider: sidemeny på PC, toppstripe og
// bunnmeny på mobil, og hvem man er innlogget som.
import { Bunntekst } from "@/components/Bunntekst";
import Link from "next/link";
import { hentAsOfDate, hentMeldinger } from "@/lib/store";
import type { Bruker } from "@/lib/types";
import { Avatar, Ikon, type IkonNavn } from "./Ikon";

const ROLLENAVN: Record<Bruker["rolle"], string> = {
  konsulent: "Konsulent",
  porteføljeleder: "Porteføljeleder",
  "daglig-leder": "Daglig leder",
};

export interface Fane {
  href: string;
  tekst: string;
  /** Kort etikett til bunnmenyen på mobil. */
  kort: string;
  ikon: IkonNavn;
}

export function faner(bruker: Bruker): Fane[] {
  if (bruker.rolle === "konsulent") {
    const b = `/konsulent/${bruker.id}`;
    return [
      { href: b, tekst: "Oversikt", kort: "Oversikt", ikon: "oversikt" },
      { href: `${b}/planlegg`, tekst: "Planlegg", kort: "Planlegg", ikon: "planlegg" },
      { href: `${b}/dag`, tekst: "Før timer", kort: "Timer", ikon: "timer" },
      { href: `${b}/innsikt`, tekst: "Innsikt", kort: "Innsikt", ikon: "innsikt" },
      { href: `${b}/prosjekter`, tekst: "Ledige prosjekter", kort: "Prosjekter", ikon: "prosjekter" },
      { href: `${b}/meldinger`, tekst: "Meldinger", kort: "Meldinger", ikon: "meldinger" },
    ];
  }
  const b = `/leder/${bruker.id}`;
  return [
    { href: b, tekst: "Teamoversikt", kort: "Team", ikon: "team" },
    { href: `${b}/kapasitet`, tekst: "Kapasitet", kort: "Kapasitet", ikon: "kapasitet" },
    ...(bruker.rolle === "porteføljeleder"
      ? [{ href: `${b}/prosjekter`, tekst: "Prosjekter", kort: "Prosjekter", ikon: "prosjekter" as const }]
      : []),
    { href: `${b}/meldinger`, tekst: "Meldinger", kort: "Meldinger", ikon: "meldinger" },
  ];
}

/** Logoen, med lenke til forsiden. Brukeren forblir innlogget. */
function Merke({ className = "" }: { className?: string }) {
  return (
    <Link href="/" aria-label="Fakturering, til forsiden" className={`inline-flex items-center gap-2 font-semibold tracking-tight ${className}`}>
      <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-white">
        <Ikon navn="logo" className="h-5 w-5" />
      </span>
      Fakturering
    </Link>
  );
}

export function AppShell({
  bruker,
  aktiv,
  bredde = "max-w-5xl",
  children,
}: {
  bruker: Bruker;
  aktiv: string;
  bredde?: string;
  children: React.ReactNode;
}) {
  const ulest = hentMeldinger(bruker.id).filter((m) => m.tilId === bruker.id && !m.lest).length;
  const menyer = faner(bruker);

  return (
    <div className="min-h-full lg:pl-64">
      {/* Sidemeny (PC) */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-surface-border bg-surface-card px-4 py-5 lg:flex">
        <Merke className="self-start px-2" />
        <nav aria-label="Hovedmeny" className="mt-8 flex flex-1 flex-col gap-1">
          {menyer.map((f) => {
            const erAktiv = f.href === aktiv;
            return (
              <Link
                key={f.href}
                href={f.href}
                aria-current={erAktiv ? "page" : undefined}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  erAktiv ? "bg-brand-soft text-brand-tekst" : "text-text-secondary hover:bg-surface-sunken hover:text-foreground"
                }`}
              >
                <Ikon navn={f.ikon} />
                <span className="flex-1">{f.tekst}</span>
                {f.ikon === "meldinger" && ulest > 0 && (
                  <span className="rounded-full bg-brand px-1.5 py-0.5 text-xs font-semibold text-white">
                    {ulest}
                    <span className="sr-only"> uleste</span>
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
        <div className="rounded-xl border border-surface-border bg-surface-sunken p-3">
          <div className="flex items-center gap-3">
            <Avatar navn={bruker.navn} />
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold">{bruker.navn}</div>
              <div className="text-xs text-text-secondary">{ROLLENAVN[bruker.rolle]}</div>
            </div>
          </div>
          <div className="mt-3 text-xs text-text-secondary">Data per {hentAsOfDate()}</div>
          <a href="/api/logout" className="knapp knapp-sekundær mt-3 w-full py-1.5 text-xs">
            <Ikon navn="ut" className="h-4 w-4" /> Bytt bruker
          </a>
        </div>
      </aside>

      {/* Toppstripe (mobil) */}
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-surface-border bg-surface-card/90 px-4 py-3 backdrop-blur lg:hidden">
        <Merke />
        <a href="/api/logout" className="flex items-center gap-2 text-sm text-text-secondary" aria-label={`${bruker.navn}, ${ROLLENAVN[bruker.rolle]} — bytt bruker`}>
          <Avatar navn={bruker.navn} størrelse="h-8 w-8 text-xs" />
          <Ikon navn="ut" className="h-4 w-4" />
        </a>
      </header>

      <main className={`mx-auto w-full ${bredde} px-4 pb-36 pt-6 sm:px-6 lg:px-10 lg:pb-24 lg:pt-10`}>
        {children}
        <Bunntekst />
      </main>

      {/* Bunnmeny (mobil) */}
      <nav aria-label="Hovedmeny" className="fixed inset-x-0 bottom-0 z-20 grid border-t border-surface-border bg-surface-card/95 backdrop-blur lg:hidden" style={{ gridTemplateColumns: `repeat(${menyer.length}, minmax(0, 1fr))` }}>
        {menyer.map((f) => {
          const erAktiv = f.href === aktiv;
          return (
            <Link
              key={f.href}
              href={f.href}
              aria-current={erAktiv ? "page" : undefined}
              className={`relative flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${erAktiv ? "text-brand-tekst" : "text-text-secondary"}`}
            >
              <Ikon navn={f.ikon} className="h-5 w-5" />
              {f.kort}
              {f.ikon === "meldinger" && ulest > 0 && (
                <span className="absolute right-1/4 top-1 h-2 w-2 rounded-full bg-brand">
                  <span className="sr-only">{ulest} uleste</span>
                </span>
              )}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

/** Sidetittel med valgfri undertekst og handling til høyre. */
export function SideTopp({ tittel, undertekst, handling }: { tittel: React.ReactNode; undertekst?: React.ReactNode; handling?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{tittel}</h1>
        {undertekst && <p className="mt-1 text-text-secondary">{undertekst}</p>}
      </div>
      {handling}
    </div>
  );
}

export function Kort({ tittel, children, handling }: { tittel?: React.ReactNode; children: React.ReactNode; handling?: React.ReactNode }) {
  return (
    <section className="kort p-5 sm:p-6">
      {(tittel || handling) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          {tittel && <h2 className="font-semibold tracking-tight">{tittel}</h2>}
          {handling}
        </div>
      )}
      {children}
    </section>
  );
}

export { Nøkkeltall } from "./Nokkeltall";
