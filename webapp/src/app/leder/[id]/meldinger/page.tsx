import { AppShell } from "@/components/AppShell";
import { Meldinger } from "@/components/Meldinger";
import { krevLederSide } from "@/lib/side";

export const dynamic = "force-dynamic";

export default async function LederMeldinger({ params, searchParams }: PageProps<"/leder/[id]/meldinger">) {
  const { id } = await params;
  const { bruker } = await krevLederSide(id);
  const med = (await searchParams).med;
  return (
    <AppShell bruker={bruker} aktiv={`/leder/${id}/meldinger`}>
      <h1 className="mb-4 text-2xl font-semibold tracking-tight sm:text-3xl">Meldinger</h1>
      <Meldinger bruker={bruker} med={typeof med === "string" ? med : undefined} base={`/leder/${id}/meldinger`} />
    </AppShell>
  );
}
