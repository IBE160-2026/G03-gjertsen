// Før timer (PRD §4.3): dagsrammen for valgt dag, synk fra integrasjoner
// og føringer som ikke ble sendt til Tripletex.
import Link from "next/link";
import { AppShell, Kort } from "@/components/AppShell";
import { erGyldigISODato, leggTilDagerISO } from "@/lib/calendar";
import { fordelPlanblokker, fraværPerDag, tilgjengeligeTimerPåDag } from "@/lib/kapasitet";
import { integrasjonerFor } from "@/lib/integrasjoner/konfig";
import { krevKonsulentSide } from "@/lib/side";
import { hentAsOfDate, hentPlanblokker, hentPorteføljer, hentProsjekter, hentTimeføringer } from "@/lib/store";
import { konsulentensProsjekter } from "@/lib/tilgang";
import { DagRamme } from "./DagRamme";
import { Integrasjoner } from "./Integrasjoner";

export const dynamic = "force-dynamic";

const DAGNAVN = ["søndag", "mandag", "tirsdag", "onsdag", "torsdag", "fredag", "lørdag"];

export default async function DagSide({ params, searchParams }: PageProps<"/konsulent/[id]/dag">) {
  const { id } = await params;
  const { bruker } = await krevKonsulentSide(id);
  const idag = hentAsOfDate();
  const ønsket = (await searchParams).dato;
  const dato = typeof ønsket === "string" && erGyldigISODato(ønsket) ? ønsket : idag;

  const alle = hentTimeføringer(id);
  const fravær = fraværPerDag(alle.filter((e) => e.dato !== dato));
  const plan = (fordelPlanblokker(hentPlanblokker(id), dato, fravær).get(dato) ?? []).map((p) => ({ prosjektId: p.prosjektId, timer: p.timer }));
  const kanFøres = dato <= idag && dato.slice(0, 4) === idag.slice(0, 4);
  const integrasjoner = integrasjonerFor(id);
  const ikkeSendt = alle.filter((e) => e.sendStatus === "ikke-sendt").length;
  const d = new Date(`${dato}T00:00:00`);

  const navLenke = "rounded-md border border-surface-border px-3 py-1.5 text-sm hover:bg-surface-card";
  return (
    <AppShell bruker={bruker} aktiv={`/konsulent/${id}/dag`} bredde="max-w-4xl">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold capitalize">
            {DAGNAVN[d.getDay()]} {d.getDate()}.{d.getMonth() + 1}.
            {dato === idag && <span className="ml-2 text-base font-normal text-text-secondary">(i dag)</span>}
          </h1>
          <nav aria-label="Velg dag" className="flex flex-wrap items-center gap-2">
            <Link className={navLenke} href={`?dato=${leggTilDagerISO(dato, -1)}`}>← Forrige</Link>
            {dato !== idag && <Link className={navLenke} href="?">I dag</Link>}
            {dato < idag && <Link className={navLenke} href={`?dato=${leggTilDagerISO(dato, 1)}`}>Neste →</Link>}
            <form method="get" className="flex items-center gap-1">
              <label htmlFor="dato" className="sr-only">Gå til dato</label>
              <input id="dato" name="dato" type="date" defaultValue={dato} max={idag} min={`${idag.slice(0, 4)}-01-01`} className="felt" />
              <button className={navLenke}>Gå</button>
            </form>
          </nav>
        </div>

        <Kort>
          <DagRamme
            key={dato}
            konsulentId={id}
            dato={dato}
            kanFøres={kanFøres}
            tilgjengelig={tilgjengeligeTimerPåDag(dato, fravær)}
            prosjekter={hentProsjekter()}
            mineProsjekter={konsulentensProsjekter(id)}
            porteføljer={hentPorteføljer()}
            føringer={alle.filter((e) => e.dato === dato)}
            plan={plan}
          />
        </Kort>

        <Integrasjoner konsulentId={id} integrasjoner={integrasjoner.map((i) => ({ kilde: i.kilde, navn: i.navn }))} ikkeSendt={ikkeSendt} />
      </div>
    </AppShell>
  );
}
