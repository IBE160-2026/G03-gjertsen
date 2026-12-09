// Teamoversikt (PRD §4.5): porteføljeleder ser sin portefølje, daglig leder
// hele selskapet (PRD FR-20).
import { AppShell } from "@/components/AppShell";
import { beregnSnapshot } from "@/lib/domain";
import { krevLederSide } from "@/lib/side";
import { hentKonsulent, hentPorteføljer } from "@/lib/store";
import { synligeKonsulenter } from "@/lib/tilgang";
import { LederDashboard } from "./LederDashboard";

export const dynamic = "force-dynamic";

export default async function LederSide({ params }: PageProps<"/leder/[id]">) {
  const { id } = await params;
  const { bruker } = await krevLederSide(id);
  const team = synligeKonsulenter(bruker).map((kid) => ({ konsulent: hentKonsulent(kid)!, snapshot: beregnSnapshot(kid)! }));
  const portefølje = hentPorteføljer().find((p) => p.lederId === id);

  return (
    <AppShell bruker={bruker} aktiv={`/leder/${id}`}>
      <header className="mb-5">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Teamoversikt</h1>
        <p className="text-text-secondary">
          {portefølje ? `Porteføljen «${portefølje.navn}»` : "Hele selskapet"} — {team.length} konsulenter
        </p>
      </header>
      <LederDashboard lederId={id} team={team} />
    </AppShell>
  );
}
