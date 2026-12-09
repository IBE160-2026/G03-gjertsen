import { AppShell } from "@/components/AppShell";
import { Meldinger } from "@/components/Meldinger";
import { krevKonsulentSide } from "@/lib/side";

export const dynamic = "force-dynamic";

export default async function KonsulentMeldinger({ params, searchParams }: PageProps<"/konsulent/[id]/meldinger">) {
  const { id } = await params;
  const { bruker } = await krevKonsulentSide(id);
  const med = (await searchParams).med;
  return (
    <AppShell bruker={bruker} aktiv={`/konsulent/${id}/meldinger`}>
      <h1 className="mb-4 text-2xl font-semibold tracking-tight sm:text-3xl">Meldinger</h1>
      <Meldinger bruker={bruker} med={typeof med === "string" ? med : undefined} base={`/konsulent/${id}/meldinger`} />
    </AppShell>
  );
}
