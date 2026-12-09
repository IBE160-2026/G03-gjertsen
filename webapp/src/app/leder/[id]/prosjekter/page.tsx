// Porteføljelederens prosjekter (PRD FR-16): merk som ledig med timer per
// uke og notat, eller lukk igjen. Ventende bli-med-forespørsler besvares
// under Meldinger (FR-18).
import { redirect } from "next/navigation";
import Link from "next/link";
import { AppShell, Kort } from "@/components/AppShell";
import { prosjektFarge } from "@/lib/farger";
import { krevLederSide } from "@/lib/side";
import { hentForespørsler, hentKonsulent, hentPorteføljer, hentProsjekter } from "@/lib/store";
import { LedigSkjema } from "./LedigSkjema";

export const dynamic = "force-dynamic";

export default async function ProsjektSide({ params }: PageProps<"/leder/[id]/prosjekter">) {
  const { id } = await params;
  const { bruker } = await krevLederSide(id);
  if (bruker.rolle !== "porteføljeleder") redirect(`/leder/${id}`);
  const portefølje = hentPorteføljer().find((p) => p.lederId === id);
  const alle = hentProsjekter();
  const mine = alle.filter((p) => p.portefoljeId && p.portefoljeId === portefølje?.id);
  const ventende = hentForespørsler().filter((f) => f.status === "venter" && mine.some((p) => p.id === f.prosjektId));

  return (
    <AppShell bruker={bruker} aktiv={`/leder/${id}/prosjekter`}>
      <h1 className="mb-1 text-2xl font-semibold tracking-tight sm:text-3xl">Prosjekter i «{portefølje?.navn}»</h1>
      <p className="mb-4 text-text-secondary">Merk prosjekter som trenger folk som ledige — konsulentene ser dem under «Ledige prosjekter».</p>
      {ventende.length > 0 && (
        <p className="mb-4 rounded-lg border px-3 py-2 text-sm" style={{ borderColor: "var(--brand)", background: "var(--brand-soft)" }}>
          {ventende.length} forespørsel(er) venter på svar:{" "}
          {ventende.map((f, i) => (
            <span key={f.id}>
              {i > 0 && ", "}
              <Link href={`/leder/${id}/meldinger?med=${f.konsulentId}`} className="lenke">
                {hentKonsulent(f.konsulentId)?.navn}
              </Link>
            </span>
          ))}
        </p>
      )}
      <div className="space-y-3">
        {mine.map((p) => (
          <Kort
            key={p.id}
            tittel={
              <span className="inline-flex items-center gap-2">
                <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: prosjektFarge(p.id, alle) }} aria-hidden="true" />
                {p.navn} <span className="font-normal text-text-secondary">· {p.kunde}</span>
              </span>
            }
            handling={
              p.åpen ? (
                <span className="text-sm font-medium" style={{ color: "var(--status-good)" }}>
                  ● Ledig — {p.åpen.timerPerUke.toLocaleString("nb-NO")} t/uke
                </span>
              ) : (
                <span className="text-sm text-text-secondary">Ikke ledig</span>
              )
            }
          >
            <LedigSkjema prosjektId={p.id} åpen={p.åpen} />
          </Kort>
        ))}
      </div>
    </AppShell>
  );
}
