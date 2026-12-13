// Lederens skrivebeskyttede visning av én konsulent (PRD FR-15): samme tall
// som konsulentens eget dashbord, men uten skjemaer — og uten enkeltføringer
// og trendinnsikt, som er konsulentens egne (PRD §7).
import Link from "next/link";
import { AppShell, Kort } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { UtilizationMeter } from "@/components/UtilizationMeter";
import { beregnSnapshot, lagKapasitetGrunnlag } from "@/lib/domain";
import { førstePlanuke, ukeoversikt } from "@/lib/kapasitet";
import { krevLederKonsulentSide } from "@/lib/side";
import { tall } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function LederKonsulentSide({ params }: PageProps<"/leder/[id]/konsulent/[konsulentId]">) {
  const { id, konsulentId } = await params;
  const { bruker, konsulent } = await krevLederKonsulentSide(id, konsulentId);
  const snapshot = beregnSnapshot(konsulentId)!;
  const g = lagKapasitetGrunnlag(konsulentId)!;
  const framover = ukeoversikt(g, førstePlanuke(g), 8);
  const fmt = (t: number) => t.toLocaleString("nb-NO", { maximumFractionDigits: 1 });

  return (
    <AppShell bruker={bruker} aktiv={`/leder/${id}`} bredde="max-w-3xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <Link href={`/leder/${id}`} className="text-sm text-text-secondary hover:underline">
            ← Teamoversikt
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{konsulent.navn}</h1>
          <p className="text-sm text-text-secondary">Skrivebeskyttet visning</p>
        </div>
        <Link href={`/leder/${id}/meldinger?med=${konsulentId}`} className="knapp knapp-primær">
          Send melding
        </Link>
      </div>
      <div className="space-y-5">
        <Kort tittel="Faktureringsgrad år-til-dato" handling={<StatusBadge severity={snapshot.severity} />}>
          <UtilizationMeter faktureringsgrad={snapshot.faktureringsgradYTD} mål={snapshot.mål} />
          <p className="mt-3 text-sm text-text-secondary">
            {tall(snapshot.fakturerbareTimerYTD, 1)} t fakturert av forventet {tall(snapshot.forventetFakturerbareTimerYTD, 1)} t.
          </p>
        </Kort>
        <Kort tittel="Hint til konsulenten">
          <p className="text-[15px] leading-relaxed">{snapshot.hint}</p>
        </Kort>
        <Kort tittel="Planlagt de neste åtte ukene">
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {framover.map((u) => (
              <li
                key={u.mandag}
                className="rounded-lg border px-3 py-2 text-sm"
                style={{ borderColor: u.uplanlagt > 0 ? "var(--status-critical)" : "var(--surface-border)", background: u.uplanlagt > 0 ? "var(--status-critical-bg)" : undefined }}
              >
                <div className="font-medium">Uke {u.ukenr}</div>
                {u.uplanlagt > 0 ? <div style={{ color: "var(--status-critical)" }}>{fmt(u.uplanlagt)} t ledig</div> : <div className="text-text-secondary">{u.tilgjengeligeFramover > 0 ? "✓ Fullt planlagt" : "Ingen arbeidstid"}</div>}
              </li>
            ))}
          </ul>
        </Kort>
      </div>
    </AppShell>
  );
}
