import { notFound } from "next/navigation";
import Link from "next/link";
import {
  hentKonsulent,
  hentPlan,
  hentProsjekter,
  hentTimeføringer,
  hentMeta,
} from "@/lib/store";
import { beregnSnapshot, nesteMåned } from "@/lib/domain";
import { KonsulentDashboard } from "./KonsulentDashboard";

export const dynamic = "force-dynamic";

export default async function KonsulentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const konsulent = hentKonsulent(id);
  if (!konsulent) notFound();

  const { asOfDate } = hentMeta();
  const kommendeMåned = nesteMåned(asOfDate);
  const snapshot = beregnSnapshot(id)!;
  const plan = hentPlan(id, kommendeMåned) ?? null;
  const prosjekter = hentProsjekter();
  const historikk = hentTimeføringer(id)
    .filter((e) => e.dato <= asOfDate)
    .sort((a, b) => (a.dato < b.dato ? 1 : -1))
    .slice(0, 14);

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:py-10">
      <div className="mb-6 flex items-center justify-between">
        <Link href="/" className="text-sm text-text-secondary hover:underline">
          ← Bytt bruker
        </Link>
        <span className="text-sm text-text-secondary">Data per {asOfDate}</span>
      </div>
      <KonsulentDashboard
        konsulent={konsulent}
        initialSnapshot={snapshot}
        initialPlan={plan}
        prosjekter={prosjekter}
        initialHistorikk={historikk}
        kommendeMåned={kommendeMåned}
        asOfDate={asOfDate}
      />
    </main>
  );
}
