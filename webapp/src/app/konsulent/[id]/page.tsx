// Konsulentens oversikt (PRD §4.1, UJ-1): nøkkeltall, status, hint,
// ukehistorikk mot ukemål, de neste ukene og meldinger.
import Link from "next/link";
import { AppShell, Kort, Nøkkeltall, SideTopp } from "@/components/AppShell";
import { Forslag } from "@/components/Forslag";
import { HintKort } from "@/components/HintKort";
import { Avatar, Ikon } from "@/components/Ikon";
import { SpørOmHint } from "@/components/SporOmHint";
import { StatusBadge } from "@/components/StatusBadge";
import { UkeHistorikk } from "@/components/UkeHistorikk";
import { UtilizationMeter } from "@/components/UtilizationMeter";
import { leggTilDagerISO, merkedag } from "@/lib/calendar";
import { beregnSnapshot, lagKapasitetGrunnlag } from "@/lib/domain";
import { tall, timer } from "@/lib/format";
import { lagForslag } from "@/lib/handlinger";
import { ekstremPeriode, månedsgrader } from "@/lib/innsikt";
import { førstePlanuke, mandagIUke, ukeoversikt } from "@/lib/kapasitet";
import { ledigeProsjekter } from "@/lib/samarbeid";
import { krevKonsulentSide } from "@/lib/side";
import { hentForespørsler, hentMeldinger } from "@/lib/store";
import { hentAlleBrukere, konsulentensProsjekter, nærmesteLeder } from "@/lib/tilgang";

export const dynamic = "force-dynamic";

const DAGER = ["søndag", "mandag", "tirsdag", "onsdag", "torsdag", "fredag", "lørdag"];
const MÅNEDER = ["januar", "februar", "mars", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "desember"];

export default async function KonsulentOversikt({ params }: PageProps<"/konsulent/[id]">) {
  const { id } = await params;
  const { bruker } = await krevKonsulentSide(id);
  const snapshot = beregnSnapshot(id)!;
  const g = lagKapasitetGrunnlag(id)!;

  const historikk = ukeoversikt(g, leggTilDagerISO(g.idag, -12 * 7), 13).filter((u) => u.tid === "fortid").slice(-12);
  const framover = ukeoversikt(g, førstePlanuke(g), 4);
  const ledigFramover = framover.reduce((s, u) => s + u.uplanlagt, 0);

  // Handlingsrettede forslag (PRD FR-26).
  const iÅr = g.føringer.filter((e) => e.dato.startsWith(g.idag.slice(0, 4)) && e.dato <= g.idag);
  const sterkestPeriode = ekstremPeriode(månedsgrader(iÅr, g.idag), "høyest");
  let sterkest;
  if (sterkestPeriode) {
    const fra = `${sterkestPeriode.fra}-01`;
    const til = `${sterkestPeriode.til}-31`;
    const perProsjekt = new Map<string, number>();
    for (const e of iÅr) {
      if (e.type === "fakturerbar" && e.prosjektId && e.dato >= fra && e.dato <= til) perProsjekt.set(e.prosjektId, (perProsjekt.get(e.prosjektId) ?? 0) + e.timer);
    }
    const topp = [...perProsjekt.entries()].sort((a, b) => b[1] - a[1])[0];
    sterkest = { periode: sterkestPeriode, prosjekt: topp ? { id: topp[0], navn: g.prosjekter.get(topp[0])?.navn ?? topp[0], timer: topp[1] } : undefined };
  }
  const mine = new Set(konsulentensProsjekter(id).map((p) => p.id));
  const ventende = new Set(hentForespørsler().filter((f) => f.konsulentId === id && f.status === "venter").map((f) => f.prosjektId));
  const leder = nærmesteLeder(id);
  let ukerIgjen = 0;
  for (let m = mandagIUke(leggTilDagerISO(g.idag, 7)); m <= `${g.idag.slice(0, 4)}-12-31`; m = leggTilDagerISO(m, 7)) ukerIgjen++;
  const forslag = lagForslag({
    konsulentId: id,
    snapshot,
    framover,
    sterkest,
    ledigeProsjekter: ledigeProsjekter().filter((p) => !mine.has(p.id) && !ventende.has(p.id)),
    nærmesteLeder: leder ? { id: leder.id, navn: leder.navn } : undefined,
    ukerIgjenAvÅret: ukerIgjen,
  });

  const navn = new Map(hentAlleBrukere().map((b) => [b.id, b.navn]));
  const meldinger = hentMeldinger(id)
    .filter((m) => m.tilId === id)
    .sort((a, b) => (a.sendt < b.sendt ? 1 : -1));
  const uleste = meldinger.filter((m) => !m.lest).length;

  const avvik = (snapshot.faktureringsgradYTD - snapshot.mål) * 100;
  const d = new Date(`${g.idag}T00:00:00`);
  const fornavn = bruker.navn.split(" ")[0];

  return (
    <AppShell bruker={bruker} aktiv={`/konsulent/${id}`} bredde="max-w-6xl">
      <SideTopp
        tittel={`Hei, ${fornavn} 👋`}
        undertekst={`${DAGER[d.getDay()][0].toUpperCase()}${DAGER[d.getDay()].slice(1)} ${d.getDate()}. ${MÅNEDER[d.getMonth()]} — her er status for året ditt.`}
        handling={
          <Link href={`/konsulent/${id}/planlegg`} className="knapp knapp-primær">
            Planlegg uka <Ikon navn="pil" className="h-4 w-4" />
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Nøkkeltall
          etikett="Faktureringsgrad"
          ikon="innsikt"
          verdi={`${tall(snapshot.faktureringsgradYTD * 100, 1)} %`}
          under={`${avvik >= 0 ? "▲ +" : "▼ "}${tall(avvik, 1)} pp mot mål`}
          tone={avvik >= 0 ? "god" : "dårlig"}
        />
        <Nøkkeltall
          etikett="Fakturert i år"
          ikon="timer"
          verdi={`${tall(snapshot.fakturerbareTimerYTD, 0)} t`}
          under={`forventet ${tall(snapshot.forventetFakturerbareTimerYTD, 0)} t`}
        />
        <Nøkkeltall
          etikett="Ledig neste 4 uker"
          ikon="planlegg"
          verdi={`${timer(ledigFramover)} t`}
          under={ledigFramover > 0 ? "! ikke planlagt ennå" : "✓ alt er planlagt"}
          tone={ledigFramover > 0 ? "dårlig" : "god"}
        />
        <Nøkkeltall
          etikett={`Planlagt, ${snapshot.kommendePeriode.navn}`}
          ikon="prosjekter"
          verdi={`${timer(snapshot.planlagtFakturerbareTimerKommendePeriode)} t`}
          under="fakturerbart"
        />
      </div>

      <div className="mt-4 grid gap-4 sm:mt-5 sm:gap-5 lg:grid-cols-3">
        <div className="space-y-4 sm:space-y-5 lg:col-span-2">
          <Kort tittel="Faktureringsgrad år-til-dato" handling={<StatusBadge severity={snapshot.severity} />}>
            <UtilizationMeter faktureringsgrad={snapshot.faktureringsgradYTD} mål={snapshot.mål} />
          </Kort>

          <Kort tittel="Fakturert per uke" handling={<span className="text-sm text-text-secondary">siste 12 uker</span>}>
            <UkeHistorikk
              uker={historikk.map((u) => ({ ukenr: u.ukenr, mandag: u.mandag, fakturerbare: u.fakturerbareFørt, ukemål: u.ukemål }))}
            />
          </Kort>

          <Kort
            tittel="De neste ukene"
            handling={
              <Link href={`/konsulent/${id}/planlegg`} className="lenke text-sm">
                Planlegg →
              </Link>
            }
          >
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {framover.map((u) => {
                const andel = u.tilgjengeligeFramover > 0 ? Math.min(1, u.planlagtFramover / u.tilgjengeligeFramover) : 1;
                return (
                  <li
                    key={u.mandag}
                    className="rounded-xl border p-3 text-sm"
                    style={{
                      borderColor: u.uplanlagt > 0 ? "var(--status-critical)" : "var(--surface-border)",
                      background: u.uplanlagt > 0 ? "var(--status-critical-bg)" : "var(--surface-sunken)",
                    }}
                  >
                    <div className="font-semibold">Uke {u.ukenr}</div>
                    {u.uplanlagt > 0 ? (
                      <div className="font-medium" style={{ color: "var(--status-critical)" }}>
                        ! {timer(u.uplanlagt)} t ledig
                      </div>
                    ) : (
                      <div className="text-text-secondary">{u.tilgjengeligeFramover > 0 ? "✓ Fullt planlagt" : "Ingen arbeidstid"}</div>
                    )}
                    {[0, 1, 2, 3, 4].map((n) => {
                      const m = merkedag(leggTilDagerISO(u.mandag, n));
                      return m && (
                        <div key={n} className="text-xs text-text-secondary">
                          {m.navn}
                        </div>
                      );
                    })}
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-progress-track" aria-hidden="true">
                      <div className="h-full rounded-full bg-progress-fill" style={{ width: `${andel * 100}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </Kort>
        </div>

        <div className="space-y-4 sm:space-y-5">
          <Kort tittel="Snakk om uka di">
            <HintKort key={snapshot.hint} hint={snapshot.hint} />
            <SpørOmHint />
          </Kort>

          <Kort tittel="Forslag til deg">
            <Forslag forslag={forslag} />
          </Kort>

          <Kort
            tittel={uleste > 0 ? `Meldinger · ${uleste} uleste` : "Meldinger"}
            handling={
              <Link href={`/konsulent/${id}/meldinger`} className="lenke text-sm">
                Alle →
              </Link>
            }
          >
            {meldinger.length === 0 ? (
              <p className="text-sm text-text-secondary">Ingen meldinger.</p>
            ) : (
              <ul className="space-y-3">
                {meldinger.slice(0, 3).map((m) => (
                  <li key={m.id} className="flex gap-3 text-sm">
                    <Avatar navn={navn.get(m.fraId) ?? "?"} størrelse="h-8 w-8 text-xs" />
                    <div className="min-w-0">
                      <div className={m.lest ? "text-text-secondary" : "font-semibold"}>
                        {!m.lest && <span className="sr-only">Ulest: </span>}
                        {navn.get(m.fraId) ?? m.fraId}
                      </div>
                      <p className="line-clamp-2 text-text-secondary">{m.tekst}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Kort>
        </div>
      </div>
    </AppShell>
  );
}
