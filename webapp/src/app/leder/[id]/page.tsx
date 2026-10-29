import { notFound } from "next/navigation";
import Link from "next/link";
import { hentLeder, hentKonsulenterForLeder, hentMeta } from "@/lib/store";
import { beregnSnapshot } from "@/lib/domain";
import { LederDashboard } from "./LederDashboard";

export const dynamic = "force-dynamic";

export default async function LederPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const leder = hentLeder(id);
  if (!leder) notFound();

  const { asOfDate } = hentMeta();
  const team = hentKonsulenterForLeder(id).map((konsulent) => ({
    konsulent,
    snapshot: beregnSnapshot(konsulent.id)!,
  }));

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:py-10">
      <div className="mb-6 flex items-center justify-between">
        <Link href="/" className="text-sm text-text-secondary hover:underline">
          ← Bytt bruker
        </Link>
        <span className="text-sm text-text-secondary">Data per {asOfDate}</span>
      </div>
      <header className="mb-6">
        <h1 className="text-2xl font-semibold">{leder.navn}</h1>
        <p className="text-text-secondary">Team-oversikt — {team.length} konsulenter</p>
      </header>
      <LederDashboard lederId={id} team={team} />
    </main>
  );
}
