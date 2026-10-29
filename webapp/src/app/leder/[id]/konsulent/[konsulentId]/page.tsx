import { notFound } from "next/navigation";
import Link from "next/link";
import { hentLeder, hentKonsulent, hentPlan, hentProsjektMap, hentMeta } from "@/lib/store";
import { beregnSnapshot, nesteMåned } from "@/lib/domain";
import { StatusBadge } from "@/components/StatusBadge";
import { UtilizationMeter } from "@/components/UtilizationMeter";

export const dynamic = "force-dynamic";

// Lederens read-only innblikk i én konsulent: samme tall som konsulentens
// eget dashbord, men UTEN skjemaene for å føre timer eller planlegge —
// det er konsulentens egne handlinger (se brief.md, leder-rollen avgrenset).
export default async function LederKonsulentPage({
  params,
}: {
  params: Promise<{ id: string; konsulentId: string }>;
}) {
  const { id, konsulentId } = await params;
  const leder = hentLeder(id);
  const konsulent = hentKonsulent(konsulentId);
  if (!leder || !konsulent || konsulent.lederId !== leder.id) notFound();

  const { asOfDate } = hentMeta();
  const kommendeMåned = nesteMåned(asOfDate);
  const snapshot = beregnSnapshot(konsulentId)!;
  const plan = hentPlan(konsulentId, kommendeMåned);
  const prosjektMap = hentProsjektMap();

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-8 sm:py-10">
      <div className="mb-6">
        <Link href={`/leder/${id}`} className="text-sm text-text-secondary hover:underline">
          ← Tilbake til team-oversikt
        </Link>
      </div>

      <header className="mb-6">
        <h1 className="text-2xl font-semibold">{konsulent.navn}</h1>
        <p className="text-text-secondary">
          Leders visning (skrivebeskyttet) — data per {asOfDate}
        </p>
      </header>

      <section className="rounded-xl border border-surface-border bg-surface-card p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-medium">Faktureringsgrad år-til-dato</h2>
          <StatusBadge severity={snapshot.severity} />
        </div>
        <UtilizationMeter faktureringsgrad={snapshot.faktureringsgradYTD} mål={snapshot.mål} />
      </section>

      <section className="mt-5 rounded-xl border border-surface-border bg-surface-card p-5 shadow-sm">
        <h2 className="mb-2 font-medium">Hint til konsulenten</h2>
        <p className="text-[15px] leading-relaxed">{snapshot.hint}</p>
      </section>

      <section className="mt-5 rounded-xl border border-surface-border bg-surface-card p-5 shadow-sm">
        <h2 className="mb-2 font-medium capitalize">Deklarert plan — {kommendeMåned}</h2>
        {plan && plan.valg.length > 0 ? (
          <ul className="space-y-1 text-sm">
            {plan.valg.map((v, i) => (
              <li key={i}>
                {prosjektMap.get(v.prosjektId)?.navn ?? v.prosjektId}: <strong>{v.timerPerDag} t/dag</strong>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-text-secondary">Ingen plan deklarert ennå.</p>
        )}
      </section>
    </main>
  );
}
