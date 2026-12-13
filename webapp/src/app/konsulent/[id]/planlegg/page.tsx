// Planleggeren (PRD §4.2): inneværende måned og de to neste.
import { AppShell } from "@/components/AppShell";
import { førsteDagINesteMåned, leggTilDagerISO } from "@/lib/calendar";
import { krevKonsulentSide } from "@/lib/side";
import { hentAsOfDate, hentPlanblokker, hentPorteføljer, hentProsjekter, hentTimeføringer } from "@/lib/store";
import { konsulentensProsjekter } from "@/lib/tilgang";
import { Planlegger } from "./Planlegger";

export const dynamic = "force-dynamic";

export default async function PlanleggSide({ params, searchParams }: PageProps<"/konsulent/[id]/planlegg">) {
  const { id } = await params;
  const { uke } = await searchParams;
  const { bruker, konsulent } = await krevKonsulentSide(id);
  const idag = hentAsOfDate();
  const [år, mnd] = idag.split("-").map(Number);
  const tredjeMåned = `${new Date(år, mnd + 1, 1).getFullYear()}-${String(new Date(år, mnd + 1, 1).getMonth() + 1).padStart(2, "0")}`;
  const sisteDag = leggTilDagerISO(førsteDagINesteMåned(tredjeMåned), -1);

  // Bare årets føringer trengs (fravær og prognose) — ikke send mer enn nødvendig.
  const føringer = hentTimeføringer(id).filter((e) => e.dato.startsWith(String(år)));
  const planProsjekter = konsulentensProsjekter(id).sort((a, b) => Number(b.fakturerbar) - Number(a.fakturerbar));

  return (
    <AppShell bruker={bruker} aktiv={`/konsulent/${id}/planlegg`}>
      <h1 className="mb-1 text-2xl font-semibold tracking-tight sm:text-3xl">Planlegg</h1>
      <p className="mb-4 text-text-secondary">
        Fyll den ledige tiden, som er markert rødt, med prosjektene dine.
      </p>
      <Planlegger
        konsulentId={id}
        idag={idag}
        mål={konsulent.mål}
        prosjekter={hentProsjekter()}
        planProsjekter={planProsjekter}
        porteføljer={hentPorteføljer()}
        føringer={føringer}
        startBlokker={hentPlanblokker(id)}
        sisteDag={sisteDag}
        visUke={typeof uke === "string" ? uke : undefined}
      />
    </AppShell>
  );
}
