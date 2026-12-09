// Ledige prosjekter (PRD FR-17, FR-18): prosjekter porteføljelederne har
// merket som ledige, med mulighet til å be om å bli med.
import { AppShell, Kort } from "@/components/AppShell";
import { BliMedKnapp } from "@/components/MeldingKlient";
import { prosjektFarge } from "@/lib/farger";
import { krevKonsulentSide } from "@/lib/side";
import { ledigeProsjekter } from "@/lib/samarbeid";
import { hentForespørsler, hentPorteføljer, hentProsjekter } from "@/lib/store";
import { konsulentensProsjekter } from "@/lib/tilgang";

export const dynamic = "force-dynamic";

export default async function LedigeProsjekter({ params }: PageProps<"/konsulent/[id]/prosjekter">) {
  const { id } = await params;
  const { bruker } = await krevKonsulentSide(id);
  const porteføljer = new Map(hentPorteføljer().map((p) => [p.id, p.navn]));
  const mine = new Set(konsulentensProsjekter(id).map((p) => p.id));
  const forespørsler = hentForespørsler().filter((f) => f.konsulentId === id);
  const alle = hentProsjekter();
  const ledige = ledigeProsjekter();

  return (
    <AppShell bruker={bruker} aktiv={`/konsulent/${id}/prosjekter`}>
      <h1 className="mb-1 text-2xl font-semibold tracking-tight sm:text-3xl">Ledige prosjekter</h1>
      <p className="mb-4 text-text-secondary">Prosjekter som trenger folk. Har du ledige uker, kan du be om å bli med.</p>
      <div className="space-y-3">
        {ledige.length === 0 && <p className="text-sm text-text-secondary">Ingen prosjekter er merket som ledige akkurat nå.</p>}
        {ledige.map((p) => {
          const siste = forespørsler.filter((f) => f.prosjektId === p.id).at(-1);
          return (
            <Kort
              key={p.id}
              tittel={
                <span className="inline-flex items-center gap-2">
                  <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: prosjektFarge(p.id, alle) }} aria-hidden="true" />
                  {p.navn}
                </span>
              }
            >
              <p className="text-sm text-text-secondary">
                {p.kunde} · {porteføljer.get(p.portefoljeId ?? "") ?? "Uten portefølje"} · trenger{" "}
                <strong className="text-foreground">{p.åpen!.timerPerUke.toLocaleString("nb-NO")} t per uke</strong>
              </p>
              {p.åpen!.notat && <p className="mt-2 text-[15px]">{p.åpen!.notat}</p>}
              <div className="mt-3">
                {mine.has(p.id) ? (
                  <span className="text-sm text-text-secondary">✓ Ligger allerede i prosjektlista di</span>
                ) : siste?.status === "avslått" ? (
                  <span className="text-sm text-text-secondary">Forespørselen din ble avslått.</span>
                ) : (
                  <BliMedKnapp prosjektId={p.id} venter={siste?.status === "venter"} />
                )}
              </div>
            </Kort>
          );
        })}
      </div>
    </AppShell>
  );
}
