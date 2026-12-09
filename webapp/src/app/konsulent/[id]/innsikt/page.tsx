// Innsikt (PRD §4.4, UJ-3): tidslinje og trendinnsikt. Bare konsulenten
// selv ser denne siden — lederne har ingen vei hit (PRD §7).
import { AppShell, Kort } from "@/components/AppShell";
import { MånedsTidslinje } from "@/components/Tidslinje";
import { prosjektFarge } from "@/lib/farger";
import { månedsgrader, trendinnsikt } from "@/lib/innsikt";
import { krevKonsulentSide } from "@/lib/side";
import { hentAsOfDate, hentProsjektMap, hentProsjekter, hentTimeføringer } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function InnsiktSide({ params }: PageProps<"/konsulent/[id]/innsikt">) {
  const { id } = await params;
  const { bruker, konsulent } = await krevKonsulentSide(id);
  const idag = hentAsOfDate();
  const føringer = hentTimeføringer(id).filter((e) => e.dato.startsWith(idag.slice(0, 4)) && e.dato <= idag);
  const måneder = månedsgrader(føringer, idag);
  const innsikt = trendinnsikt(føringer, idag, hentProsjektMap());
  const prosjekter = hentProsjekter();

  return (
    <AppShell bruker={bruker} aktiv={`/konsulent/${id}/innsikt`}>
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Innsikt</h1>
          <p className="text-text-secondary">Et tilbakeblikk på året ditt. Bare du ser denne siden.</p>
        </div>
        <Kort tittel={`Faktureringsgrad per måned, ${idag.slice(0, 4)}`}>
          <MånedsTidslinje måneder={måneder} mål={konsulent.mål} />
        </Kort>
        <Kort tittel="Trender">
          {innsikt.length === 0 ? (
            <p className="text-sm text-text-secondary">
              Ikke nok historikk ennå — innsikt vises når du har minst tre hele måneder med timer, og når forskjellene er store nok til å si noe.
            </p>
          ) : (
            <ul className="space-y-4">
              {innsikt.map((i) => (
                <li key={i.tekst} className="text-[15px] leading-relaxed">
                  {i.tekst}
                  {i.prosjekter && (
                    <ul className="mt-2 space-y-1 text-sm">
                      {i.prosjekter.map((p) => (
                        <li key={p.navn} className="flex items-center gap-2">
                          <span className="inline-block h-2.5 w-2.5 rounded-full" aria-hidden="true" style={{ background: prosjektFarge(prosjekter.find((x) => x.navn === p.navn)?.id ?? null, prosjekter) }} />
                          {p.navn} <span className="tabular-nums text-text-secondary">— {p.timer.toLocaleString("nb-NO", { maximumFractionDigits: 1 })} t</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Kort>
      </div>
    </AppShell>
  );
}
