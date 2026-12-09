// Kapasitetsrutenett (PRD FR-14): konsulenter × uker, de siste fire og de
// neste åtte. Fortid: ufakturert tid (under ukemålet). Framtid: uplanlagt
// kapasitet. Rødt bare der det er noe å gjøre — alltid med antall timer.
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { leggTilDagerISO } from "@/lib/calendar";
import { lagKapasitetGrunnlag } from "@/lib/domain";
import { ukeoversikt } from "@/lib/kapasitet";
import { krevLederSide } from "@/lib/side";
import { hentAsOfDate, hentKonsulent } from "@/lib/store";
import { synligeKonsulenter } from "@/lib/tilgang";

export const dynamic = "force-dynamic";

export default async function KapasitetSide({ params }: PageProps<"/leder/[id]/kapasitet">) {
  const { id } = await params;
  const { bruker } = await krevLederSide(id);
  const idag = hentAsOfDate();
  const rader = synligeKonsulenter(bruker)
    .map((kid) => ({ konsulent: hentKonsulent(kid)!, uker: ukeoversikt(lagKapasitetGrunnlag(kid)!, leggTilDagerISO(idag, -28), 12) }))
    .sort((a, b) => a.konsulent.navn.localeCompare(b.konsulent.navn, "no"));
  const uker = rader[0]?.uker ?? [];
  const fmt = (t: number) => t.toLocaleString("nb-NO", { maximumFractionDigits: 1 });

  return (
    <AppShell bruker={bruker} aktiv={`/leder/${id}/kapasitet`} bredde="max-w-7xl">
      <h1 className="mb-1 text-2xl font-semibold tracking-tight sm:text-3xl">Kapasitet</h1>
      <p className="mb-4 max-w-3xl text-text-secondary">
        De siste fire ukene viser <strong>ufakturert tid</strong> (timer under ukemålet). Denne uka og de neste viser{" "}
        <strong>uplanlagt kapasitet</strong> (timer ingen planblokk dekker). Røde celler er der det finnes tid å fylle.
      </p>
      <div className="overflow-x-auto kort">
        <table className="w-full min-w-[900px] whitespace-nowrap text-sm">
          <thead>
            <tr className="border-b border-surface-border text-text-secondary">
              <th className="sticky left-0 bg-surface-card px-3 py-2 text-left">Konsulent</th>
              {uker.map((u) => (
                <th key={u.mandag} className={`px-2 py-2 text-center font-medium ${u.tid === "nå" ? "text-foreground" : ""}`}>
                  Uke {u.ukenr}
                  <div className="text-xs font-normal">{u.tid === "fortid" ? "ufakturert" : u.tid === "nå" ? "denne uka" : "uplanlagt"}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rader.map(({ konsulent, uker: kUker }) => (
              <tr key={konsulent.id} className="border-b border-surface-border last:border-0">
                <th scope="row" className="sticky left-0 bg-surface-card px-3 py-1.5 text-left font-medium">
                  <Link href={`/leder/${id}/konsulent/${konsulent.id}`} className="hover:underline">
                    {konsulent.navn}
                  </Link>
                </th>
                {kUker.map((u) => {
                  const t = u.tid === "fortid" ? u.ufakturert : u.uplanlagt;
                  const rød = t > 0;
                  return (
                    <td key={u.mandag} className="px-1 py-1 text-center">
                      <span
                        className="block rounded px-1.5 py-1 tabular-nums"
                        style={rød ? { background: "var(--status-critical-bg)", color: "var(--status-critical)", fontWeight: 600 } : { color: "var(--text-secondary)" }}
                        title={rød ? `${fmt(t)} t ${u.tid === "fortid" ? "ufakturert" : "ledig"}` : "Ingenting å fylle"}
                      >
                        {rød ? `${fmt(t)} t` : "✓"}
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
