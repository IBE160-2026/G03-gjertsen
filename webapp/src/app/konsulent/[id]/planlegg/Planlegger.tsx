"use client";

// Visuell planlegger (PRD §4.2, UJ-1). Konsulenten drar prosjekter fra
// prosjektlista inn på en uke eller en dag. Prognosen regnes ut lokalt med
// de samme funksjonene som serveren bruker (lib/kapasitet.ts), slik at den
// oppdateres mens man planlegger; endringene lagres via API-et.
// Alt som kan gjøres med dra-og-slipp kan også gjøres med skjemaet
// «Legg til» og knappene på hver blokk (tastatur).

import { useMemo, useState } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useDndContext,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { leggTilDagerISO, merkedag, type Merkedag } from "@/lib/calendar";
import { prosjektFarge } from "@/lib/farger";
import {
  fordelPlanblokker,
  fraværPerDag,
  førstePlanuke,
  projisertFaktureringsgrad,
  tilgjengeligeTimerPåDag,
  ukeoversikt,
  type KapasitetGrunnlag,
  type PlanlagtPåDag,
  type Ukestatus,
} from "@/lib/kapasitet";
import { Håndtak } from "@/components/Ikon";
import { NyttProsjektSkjema } from "@/components/NyttProsjekt";
import type { PlanBlokk, Portfolio, Project, TimeEntry } from "@/lib/types";

const MÅNEDER = ["januar", "februar", "mars", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "desember"];
const KORT_MÅNED = ["jan.", "feb.", "mars", "apr.", "mai", "juni", "juli", "aug.", "sep.", "okt.", "nov.", "des."];
const UKEDAGER = ["Man", "Tir", "Ons", "Tor", "Fre"];

interface Props {
  konsulentId: string;
  idag: string;
  mål: number;
  prosjekter: Project[];
  planProsjekter: Project[];
  porteføljer: Portfolio[];
  føringer: TimeEntry[];
  startBlokker: PlanBlokk[];
  /** Siste dag planleggeren viser (slutten av måneden to måneder fram). */
  sisteDag: string;
  /** Mandagen i uka som skal vises først (lenke fra KI-chatten). */
  visUke?: string;
}

type DragData = { type: "prosjekt"; prosjektId: string } | { type: "blokk"; blokk: PlanBlokk };
type DropData = { omfang: "uke" | "dag"; dato: string };

export function Planlegger(props: Props) {
  const { konsulentId, idag, mål, føringer, sisteDag } = props;
  // Prosjektene er tilstand: nye prosjekter (PRD FR-25) legges til uten omlasting,
  // og et prosjekt man planlegger på blir en del av prosjektlista.
  const [prosjekter, setProsjekter] = useState(props.prosjekter);
  const [mineIder, setMineIder] = useState(() => new Set(props.planProsjekter.map((p) => p.id)));
  const [visAndre, setVisAndre] = useState(false);
  const [nyttÅpent, setNyttÅpent] = useState(false);
  const [sistOpprettet, setSistOpprettet] = useState<string | null>(null);
  const sorter = (a: Project, b: Project) => Number(b.fakturerbar) - Number(a.fakturerbar) || a.navn.localeCompare(b.navn, "no");
  const planProsjekter = useMemo(() => prosjekter.filter((p) => mineIder.has(p.id)).sort(sorter), [prosjekter, mineIder]);
  const andreProsjekter = useMemo(() => prosjekter.filter((p) => !mineIder.has(p.id)).sort(sorter), [prosjekter, mineIder]);
  const [blokker, setBlokker] = useState(props.startBlokker);
  const [feil, setFeil] = useState<string | null>(null);
  const [åpneUker, setÅpneUker] = useState<Set<string>>(new Set());
  const [drar, setDrar] = useState<DragData | null>(null);
  const [visning, setVisning] = useState<"uke" | "måned">("uke");
  const [valgtUke, setValgtUke] = useState(props.visUke ?? "");

  // Når serveren sender nye data (KI-chatten la inn en plan) eller en ny uke,
  // tas de inn under rendering, slik React anbefaler.
  const [forrige, setForrige] = useState({ blokker: props.startBlokker, uke: props.visUke });
  if (forrige.blokker !== props.startBlokker || forrige.uke !== props.visUke) {
    setForrige({ blokker: props.startBlokker, uke: props.visUke });
    if (forrige.blokker !== props.startBlokker) setBlokker(props.startBlokker);
    if (props.visUke && forrige.uke !== props.visUke) {
      setValgtUke(props.visUke);
      setVisning("uke");
    }
  }

  const prosjektMap = useMemo(() => new Map(prosjekter.map((p) => [p.id, p])), [prosjekter]);
  const fravær = useMemo(() => fraværPerDag(føringer), [føringer]);
  const g: KapasitetGrunnlag = useMemo(
    () => ({ føringer, blokker, prosjekter: prosjektMap, mål, idag }),
    [føringer, blokker, prosjektMap, mål, idag],
  );

  // Begynn på første uke med arbeidstid igjen: på en søndag er det neste uke.
  const uker = useMemo(() => {
    const start = førstePlanuke(g);
    return ukeoversikt(g, start, Math.ceil((dagerMellom(start, sisteDag) + 1) / 7));
  }, [g, sisteDag]);
  const perDag = useMemo(() => fordelPlanblokker(blokker, idag, fravær), [blokker, idag, fravær]);

  // Uker grupperes på måneden torsdagen ligger i (ISO), så en uke som
  // krysser et månedsskifte vises hel, én gang.
  const måneder = useMemo(() => {
    const grupper = new Map<string, Ukestatus[]>();
    for (const u of uker) {
      const m = leggTilDagerISO(u.mandag, 3).slice(0, 7);
      if (!grupper.has(m)) grupper.set(m, []);
      grupper.get(m)!.push(u);
    }
    return [...grupper.entries()].map(([m, ukerIMnd]) => {
      const [år, mnd] = m.split("-").map(Number);
      const sisteIMnd = leggTilDagerISO(`${m}-01`, new Date(år, mnd, 0).getDate() - 1);
      return { måned: m, navn: MÅNEDER[mnd - 1], uker: ukerIMnd, prognose: projisertFaktureringsgrad(g, sisteIMnd) };
    });
  }, [uker, g]);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
    useSensor(KeyboardSensor),
  );

  // --- Lagring (optimistisk, med tilbakerulling ved feil) ---
  async function api(url: string, init: RequestInit) {
    const res = await fetch(url, { ...init, headers: { "content-type": "application/json" } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.feil ?? "Kunne ikke lagre.");
    return data;
  }
  const base = `/api/consultants/${konsulentId}/planblokker`;

  async function leggTil(prosjektId: string, omfang: "uke" | "dag", dato: string, timer: number) {
    setFeil(null);
    const midlertidig: PlanBlokk = { id: `ny-${Date.now()}`, konsulentId, prosjektId, omfang, dato, timer };
    setBlokker((b) => [...b, midlertidig]);
    try {
      const { blokk } = await api(base, { method: "POST", body: JSON.stringify({ prosjektId, omfang, dato, timer }) });
      setBlokker((b) => b.map((x) => (x.id === midlertidig.id ? blokk : x)));
      setMineIder((m) => (m.has(prosjektId) ? m : new Set(m).add(prosjektId)));
    } catch (e) {
      setBlokker((b) => b.filter((x) => x.id !== midlertidig.id));
      setFeil((e as Error).message);
    }
  }

  async function endre(id: string, endring: Partial<PlanBlokk>) {
    setFeil(null);
    const før = blokker;
    setBlokker((b) => b.map((x) => (x.id === id ? { ...x, ...endring } : x)));
    try {
      await api(`${base}/${id}`, { method: "PATCH", body: JSON.stringify(endring) });
    } catch (e) {
      setBlokker(før);
      setFeil((e as Error).message);
    }
  }

  async function slett(id: string) {
    setFeil(null);
    const før = blokker;
    setBlokker((b) => b.filter((x) => x.id !== id));
    try {
      await api(`${base}/${id}`, { method: "DELETE" });
    } catch (e) {
      setBlokker(før);
      setFeil((e as Error).message);
    }
  }

  function standardTimer(omfang: "uke" | "dag", dato: string): number {
    if (omfang === "uke") {
      const u = uker.find((x) => x.mandag === dato);
      return u && u.uplanlagt > 0 ? halvtime(u.uplanlagt) : 7.5;
    }
    const ledig = tilgjengeligeTimerPåDag(dato, fravær) - sum(perDag.get(dato) ?? []);
    return ledig > 0 ? halvtime(ledig) : 1;
  }

  function påSlipp({ active, over }: DragEndEvent) {
    setDrar(null);
    if (!over) return;
    const fra = active.data.current as DragData;
    const til = over.data.current as DropData;
    if (fra.type === "prosjekt") {
      leggTil(fra.prosjektId, til.omfang, til.dato, standardTimer(til.omfang, til.dato));
    } else if (fra.blokk.omfang !== til.omfang || fra.blokk.dato !== til.dato) {
      endre(fra.blokk.id, { omfang: til.omfang, dato: til.dato });
    }
  }

  const navn = (id: string) => prosjektMap.get(id)?.navn ?? id;

  return (
    <DndContext id="planlegger" sensors={sensors} onDragStart={(e: DragStartEvent) => setDrar(e.active.data.current as DragData)} onDragEnd={påSlipp} onDragCancel={() => setDrar(null)}>
      <div className="space-y-5">
        <section className="sticky top-14 z-10 -mx-4 border-b border-surface-border bg-background/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:top-0 lg:-mx-10 lg:px-10">
          <h2 className="text-sm font-semibold">Dra et prosjekt ned i kalenderen</h2>
          <p className="mb-2 text-xs text-text-secondary">
            Slipp det på en dag, eller på «Hele uka» for å fordele timene.
            <span className="pointer-fine:hidden"> Hold fingeren på prosjektet et øyeblikk før du drar.</span>
          </p>
          <ul className="flex flex-wrap items-center gap-2">
            {planProsjekter.map((p) => (
              <li key={p.id}>
                <ProsjektChip prosjekt={p} farge={prosjektFarge(p.id, prosjekter)} />
              </li>
            ))}
            {andreProsjekter.length > 0 && (
              <li>
                <button onClick={() => setVisAndre((v) => !v)} aria-expanded={visAndre} className="knapp py-1.5 text-text-secondary hover:text-foreground">
                  {visAndre ? "Færre prosjekter" : `Flere prosjekter (${andreProsjekter.length})`}
                </button>
              </li>
            )}
            <li>
              <button onClick={() => setNyttÅpent((v) => !v)} aria-expanded={nyttÅpent} className="knapp py-1.5 text-brand-tekst hover:bg-brand-soft">
                + Nytt prosjekt
              </button>
            </li>
          </ul>
          {visAndre && (
            <div className="mt-3">
              <h3 className="overskrift-liten mb-2">Andre prosjekter i selskapet</h3>
              <ul className="flex flex-wrap gap-2">
                {andreProsjekter.map((p) => (
                  <li key={p.id}>
                    <ProsjektChip prosjekt={p} farge={prosjektFarge(p.id, prosjekter)} />
                  </li>
                ))}
              </ul>
            </div>
          )}
          {nyttÅpent && (
            <NyttProsjektSkjema
              porteføljer={props.porteføljer}
              avbryt={() => setNyttÅpent(false)}
              opprettet={(p) => {
                setProsjekter((ps) => [...ps, p]);
                setMineIder((m) => new Set(m).add(p.id));
                setSistOpprettet(p.id);
                setNyttÅpent(false);
              }}
            />
          )}
          {feil && (
            <p role="alert" className="mt-2 text-sm" style={{ color: "var(--status-critical)" }}>
              {feil}
            </p>
          )}
        </section>

        <div role="group" aria-label="Visning" className="inline-flex rounded-xl border border-surface-border bg-surface-card p-1 shadow-sm">
          {(["uke", "måned"] as const).map((v) => (
            <button
              key={v}
              onClick={() => setVisning(v)}
              aria-pressed={visning === v}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${visning === v ? "bg-brand-soft text-brand-tekst" : "text-text-secondary hover:text-foreground"}`}
            >
              {v === "uke" ? "Uke" : "Måned"}
            </button>
          ))}
        </div>

        {visning === "uke" && (
          <UkeKalender
            uker={uker}
            valgt={uker.some((u) => u.mandag === valgtUke) ? valgtUke : uker[0].mandag}
            velg={setValgtUke}
            idag={idag}
            blokker={blokker}
            perDag={perDag}
            fravær={fravær}
            prosjekter={prosjekter}
            navn={navn}
            endre={endre}
            slett={slett}
            skjema={{ planProsjekter, andreProsjekter, nyttProsjekt: () => setNyttÅpent(true), sistOpprettet, leggTil, standardTimer }}
          />
        )}

        {visning === "måned" && måneder.map((m) => (
          <section key={m.måned} aria-labelledby={`mnd-${m.måned}`}>
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
              <h2 id={`mnd-${m.måned}`} className="text-lg font-semibold capitalize">
                {m.navn}
              </h2>
              <p className="text-sm">
                Projisert faktureringsgrad ved månedsslutt:{" "}
                <strong className="tabular-nums">{prosent(m.prognose)}</strong>{" "}
                <span className="text-text-secondary">
                  (mål {prosent(mål)}) {m.prognose >= mål ? "✓ på mål" : "↓ under mål"}
                </span>
              </p>
            </div>
            <div className="space-y-3">
              {m.uker.map((u) => (
                <UkeKort
                  key={u.mandag}
                  uke={u}
                  idag={idag}
                  blokker={blokker}
                  perDag={perDag}
                  fravær={fravær}
                  prosjekter={prosjekter}
                  planProsjekter={planProsjekter}
                  andreProsjekter={andreProsjekter}
                  nyttProsjekt={() => setNyttÅpent(true)}
                  sistOpprettet={sistOpprettet}
                  navn={navn}
                  åpen={åpneUker.has(u.mandag)}
                  vekslÅpen={() =>
                    setÅpneUker((s) => {
                      const n = new Set(s);
                      if (n.has(u.mandag)) n.delete(u.mandag);
                      else n.add(u.mandag);
                      return n;
                    })
                  }
                  leggTil={leggTil}
                  endre={endre}
                  slett={slett}
                  standardTimer={standardTimer}
                />
              ))}
            </div>
          </section>
        ))}
      </div>
      <DragOverlay dropAnimation={null}>
        {drar && (
          <div className="inline-flex cursor-grabbing items-center gap-2 rounded-lg bg-surface-card px-3 py-2 text-sm font-medium shadow-xl ring-2 ring-brand">
            <Håndtak className="h-4 w-3 text-brand-tekst" />
            {drar.type === "prosjekt" ? navn(drar.prosjektId) : `${navn(drar.blokk.prosjektId)} · ${fmt(drar.blokk.timer)} t`}
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}

function ProsjektChip({ prosjekt, farge }: { prosjekt: Project; farge: string }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `prosjekt:${prosjekt.id}`,
    data: { type: "prosjekt", prosjektId: prosjekt.id } satisfies DragData,
  });
  return (
    <button
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      aria-label={`Dra ${prosjekt.navn} inn på en uke eller dag`}
      title="Dra meg inn i kalenderen"
      className="group inline-flex cursor-grab select-none items-center gap-2 rounded-lg border border-surface-border bg-surface-card py-2 pl-2 pr-3 text-sm font-medium shadow-md transition hover:-translate-y-0.5 hover:border-brand hover:shadow-lg active:cursor-grabbing"
      style={{ opacity: isDragging ? 0.4 : 1, touchAction: "manipulation", borderLeft: `4px solid ${farge}` }}
    >
      <Håndtak className="h-4 w-3 text-text-secondary group-hover:text-brand-tekst" />
      {prosjekt.navn}
      {!prosjekt.fakturerbar && <span className="text-xs text-text-secondary">(internt)</span>}
    </button>
  );
}

interface UkeKortProps {
  uke: Ukestatus;
  idag: string;
  blokker: PlanBlokk[];
  perDag: Map<string, { prosjektId: string; timer: number }[]>;
  fravær: Map<string, number>;
  prosjekter: Project[];
  planProsjekter: Project[];
  andreProsjekter: Project[];
  nyttProsjekt: () => void;
  sistOpprettet: string | null;
  navn: (id: string) => string;
  åpen: boolean;
  vekslÅpen: () => void;
  leggTil: (prosjektId: string, omfang: "uke" | "dag", dato: string, timer: number) => void;
  endre: (id: string, endring: Partial<PlanBlokk>) => void;
  slett: (id: string) => void;
  standardTimer: (omfang: "uke" | "dag", dato: string) => number;
}

function UkeKort(p: UkeKortProps) {
  const { uke, idag } = p;
  const kanPlanlegges = uke.tilgjengeligeFramover > 0;
  const { setNodeRef, isOver } = useDroppable({ id: `uke:${uke.mandag}`, data: { omfang: "uke", dato: uke.mandag } satisfies DropData, disabled: !kanPlanlegges });
  const drar = useDndContext().active !== null;
  const ukeblokker = p.blokker.filter((b) => b.omfang === "uke" && b.dato === uke.mandag);
  const dager = [0, 1, 2, 3, 4].map((i) => leggTilDagerISO(uke.mandag, i));
  const dagblokkerIUka = p.blokker.filter((b) => b.omfang === "dag" && dager.includes(b.dato));

  // Fordeling per prosjekt til kapasitetsstolpen (fra i dag og ut uka).
  const perProsjekt = new Map<string, number>();
  for (const d of dager) {
    if (d < idag) continue;
    for (const x of p.perDag.get(d) ?? []) perProsjekt.set(x.prosjektId, (perProsjekt.get(x.prosjektId) ?? 0) + x.timer);
  }
  const ledig = uke.uplanlagt;
  const kapasitet = Math.max(uke.tilgjengeligeFramover, uke.planlagtFramover);
  const fakturerbarAndel = uke.tilgjengeligeFramover > 0 ? uke.planlagtFakturerbartFramover / uke.tilgjengeligeFramover : 0;

  return (
    <article
      ref={setNodeRef}
      aria-label={`Uke ${uke.ukenr}`}
      className="rounded-xl border bg-surface-card p-4 shadow-sm transition"
      style={{
        borderColor: isOver || (drar && kanPlanlegges) ? "var(--brand)" : ledig > 0 ? "var(--status-critical)" : "var(--surface-border)",
        borderStyle: drar && kanPlanlegges && !isOver ? "dashed" : undefined,
        background: isOver ? "var(--brand-soft)" : ledig > 0 ? "var(--status-critical-bg)" : undefined,
      }}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-medium">
          Uke {uke.ukenr} <span className="font-normal text-text-secondary">· {ukeEtikett(uke.mandag)}</span>
          {uke.tid === "nå" && <span className="ml-2 text-xs text-text-secondary">(denne uka, fra i dag)</span>}
          {dager.map((d) => {
            const m = merkedag(d);
            return m && <MerkedagTekst key={d} dag={m} className="ml-2 font-normal" />;
          })}
        </h3>
        <div className="text-sm">
          <UkeStatusTekst uke={uke} />
          {kanPlanlegges && <span className="ml-3 text-text-secondary">fakturerbart {prosent(fakturerbarAndel)}</span>}
        </div>
      </div>

      {/* Kapasitetsstolpe: planlagte timer per prosjekt mot tilgjengelige timer framover. */}
      {kapasitet > 0 && (
        <div className="mt-3 flex h-3 w-full gap-[2px] overflow-hidden rounded-full" style={{ background: "var(--progress-track)" }} aria-hidden="true">
          {[...perProsjekt.entries()].map(([pid, t]) => (
            <div key={pid} style={{ width: `${(t / kapasitet) * 100}%`, background: prosjektFarge(pid, p.prosjekter) }} />
          ))}
        </div>
      )}
      <p className="sr-only">
        {fmt(uke.planlagtFramover)} av {fmt(uke.tilgjengeligeFramover)} tilgjengelige timer er planlagt.
      </p>

      <ul className="mt-3 flex flex-wrap gap-2">
        {ukeblokker.map((b) => (
          <li key={b.id}>
            <BlokkChip blokk={b} navn={p.navn(b.prosjektId)} farge={prosjektFarge(b.prosjektId, p.prosjekter)} endre={p.endre} slett={p.slett} />
          </li>
        ))}
        {ukeblokker.length === 0 && kanPlanlegges && <li className="text-sm text-text-secondary">{drar ? "Slipp her for å planlegge hele uka" : "Dra et prosjekt hit for å planlegge hele uka."}</li>}
      </ul>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button onClick={p.vekslÅpen} aria-expanded={p.åpen} className="lenke text-sm">
          {p.åpen ? "Skjul dager" : `Planlegg dag for dag${dagblokkerIUka.length ? ` (${dagblokkerIUka.length})` : ""}`}
        </button>
        <LeggTilSkjema uke={uke} dager={dager} idag={idag} fravær={p.fravær} planProsjekter={p.planProsjekter} andreProsjekter={p.andreProsjekter} nyttProsjekt={p.nyttProsjekt} sistOpprettet={p.sistOpprettet} leggTil={p.leggTil} standardTimer={p.standardTimer} />
      </div>

      {p.åpen && (
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-5">
          {dager.map((d, i) => (
            <DagCelle
              key={d}
              dato={d}
              ukedag={UKEDAGER[i]}
              idag={idag}
              tilgjengelig={tilgjengeligeTimerPåDag(d, p.fravær)}
              planlagt={sum(p.perDag.get(d) ?? [])}
              blokker={dagblokkerIUka.filter((b) => b.dato === d)}
              navn={p.navn}
              prosjekter={p.prosjekter}
              endre={p.endre}
              slett={p.slett}
            />
          ))}
        </div>
      )}
    </article>
  );
}

function DagCelle(p: {
  dato: string;
  ukedag: string;
  idag: string;
  tilgjengelig: number;
  planlagt: number;
  blokker: PlanBlokk[];
  navn: (id: string) => string;
  prosjekter: Project[];
  endre: (id: string, e: Partial<PlanBlokk>) => void;
  slett: (id: string) => void;
}) {
  const passert = p.dato < p.idag;
  const kanPlanlegges = !passert && p.tilgjengelig > 0;
  const { setNodeRef, isOver } = useDroppable({
    id: `dag:${p.dato}`,
    data: { omfang: "dag", dato: p.dato } satisfies DropData,
    disabled: !kanPlanlegges,
  });
  const drar = useDndContext().active !== null;
  const ledig = Math.max(0, p.tilgjengelig - p.planlagt);
  const dag = merkedag(p.dato);
  return (
    <div
      ref={setNodeRef}
      className="min-h-20 rounded-lg border p-2 text-xs"
      style={{
        borderColor: isOver || (drar && kanPlanlegges) ? "var(--brand)" : "var(--surface-border)",
        borderStyle: drar && kanPlanlegges && !isOver ? "dashed" : undefined,
        background: isOver ? "var(--brand-soft)" : kanPlanlegges ? "var(--surface-card)" : "var(--background)",
        opacity: kanPlanlegges ? 1 : 0.6,
      }}
    >
      <div className="mb-1 flex justify-between font-medium">
        <span>
          {p.ukedag} {Number(p.dato.slice(8))}.
        </span>
        <span className="font-normal text-text-secondary">
          {passert ? "passert" : p.tilgjengelig === 0 ? (dag?.rød ? "" : "fri") : ledig > 0 ? `${fmt(ledig)} t ledig` : "✓"}
        </span>
      </div>
      {dag && <MerkedagTekst dag={dag} />}
      <div className="flex flex-col gap-1">
        {p.blokker.map((b) => (
          <BlokkChip key={b.id} blokk={b} navn={p.navn(b.prosjektId)} farge={prosjektFarge(b.prosjektId, p.prosjekter)} endre={p.endre} slett={p.slett} kompakt />
        ))}
      </div>
    </div>
  );
}

function BlokkChip({
  blokk,
  navn,
  farge,
  endre,
  slett,
  kompakt,
}: {
  blokk: PlanBlokk;
  navn: string;
  farge: string;
  endre: (id: string, e: Partial<PlanBlokk>) => void;
  slett: (id: string) => void;
  kompakt?: boolean;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `blokk:${blokk.id}`,
    data: { type: "blokk", blokk } satisfies DragData,
    disabled: blokk.id.startsWith("ny-"),
  });
  const knapp = "rounded px-1.5 leading-5 hover:bg-background disabled:opacity-40";
  return (
    <div
      className={`inline-flex items-center gap-1 rounded-md border border-surface-border bg-surface-card ${kompakt ? "px-1.5 py-0.5" : "px-2 py-1"} text-sm`}
      style={{ opacity: isDragging ? 0.4 : 1, borderLeft: `4px solid ${farge}` }}
    >
      <span ref={setNodeRef} {...listeners} {...attributes} className="inline-flex cursor-grab items-center gap-1.5 active:cursor-grabbing" title="Dra for å flytte" aria-label={`Flytt ${navn}, ${fmt(blokk.timer)} timer`} style={{ maxWidth: kompakt ? "7rem" : "14rem" }}>
        <Håndtak className="h-3.5 w-2.5 text-text-secondary" />
        <span className="truncate">{navn}</span>
      </span>
      <button className={knapp} onClick={() => endre(blokk.id, { timer: blokk.timer - 0.5 })} disabled={blokk.timer <= 0.5} aria-label={`Trekk fra en halvtime på ${navn}`}>
        −
      </button>
      <span className="tabular-nums">{fmt(blokk.timer)} t</span>
      <button className={knapp} onClick={() => endre(blokk.id, { timer: blokk.timer + 0.5 })} aria-label={`Legg til en halvtime på ${navn}`}>
        +
      </button>
      <button className={knapp} onClick={() => slett(blokk.id)} aria-label={`Fjern ${navn}`}>
        ✕
      </button>
    </div>
  );
}

/** Tastatur-/skjemaalternativ til dra-og-slipp (PRD FR-4). */
function LeggTilSkjema(p: {
  uke: Ukestatus;
  dager: string[];
  idag: string;
  fravær: Map<string, number>;
  planProsjekter: Project[];
  andreProsjekter: Project[];
  nyttProsjekt: () => void;
  sistOpprettet: string | null;
  leggTil: (prosjektId: string, omfang: "uke" | "dag", dato: string, timer: number) => void;
  standardTimer: (omfang: "uke" | "dag", dato: string) => number;
}) {
  const [åpen, setÅpen] = useState(false);
  const [prosjekt, setProsjekt] = useState(p.planProsjekter[0]?.id ?? "");
  const [hvor, setHvor] = useState("uke");
  const [timer, setTimer] = useState("");
  // Et nettopp opprettet prosjekt velges automatisk (justert under rendering,
  // slik React anbefaler, i stedet for i en effekt).
  const [forrigeOpprettet, setForrigeOpprettet] = useState(p.sistOpprettet);
  if (p.sistOpprettet !== forrigeOpprettet) {
    setForrigeOpprettet(p.sistOpprettet);
    if (p.sistOpprettet) setProsjekt(p.sistOpprettet);
  }
  const dagvalg = p.dager.filter((d) => d >= p.idag && tilgjengeligeTimerPåDag(d, p.fravær) > 0);

  if (!åpen) {
    return (
      <button onClick={() => setÅpen(true)} className="lenke text-sm">
        + Legg til
      </button>
    );
  }
  const omfang = hvor === "uke" ? "uke" : "dag";
  const dato = hvor === "uke" ? p.uke.mandag : hvor;
  const felt = "felt";
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const t = timer ? Number(timer.replace(",", ".")) : p.standardTimer(omfang, dato);
        p.leggTil(prosjekt, omfang, dato, t);
        setTimer("");
        setÅpen(false);
      }}
    >
      <label className="sr-only" htmlFor={`p-${p.uke.mandag}`}>Prosjekt</label>
      <select
        id={`p-${p.uke.mandag}`}
        value={prosjekt}
        onChange={(e) => (e.target.value === "__nytt" ? p.nyttProsjekt() : setProsjekt(e.target.value))}
        className={felt}
      >
        <optgroup label="Dine prosjekter">
          {p.planProsjekter.map((x) => (
            <option key={x.id} value={x.id}>{x.navn}{x.fakturerbar ? "" : " (internt)"}</option>
          ))}
        </optgroup>
        {p.andreProsjekter.length > 0 && (
          <optgroup label="Andre prosjekter i selskapet">
            {p.andreProsjekter.map((x) => (
              <option key={x.id} value={x.id}>{x.navn}{x.fakturerbar ? ` · ${x.kunde}` : " (internt)"}</option>
            ))}
          </optgroup>
        )}
        <option value="__nytt">＋ Nytt prosjekt …</option>
      </select>
      <label className="sr-only" htmlFor={`h-${p.uke.mandag}`}>Hvor</label>
      <select id={`h-${p.uke.mandag}`} value={hvor} onChange={(e) => setHvor(e.target.value)} className={felt}>
        <option value="uke">Hele uka</option>
        {dagvalg.map((d) => (
          <option key={d} value={d}>{UKEDAGER[(new Date(`${d}T00:00:00`).getDay() + 6) % 7]} {Number(d.slice(8))}.</option>
        ))}
      </select>
      <label className="sr-only" htmlFor={`t-${p.uke.mandag}`}>Timer</label>
      <input id={`t-${p.uke.mandag}`} inputMode="decimal" placeholder={`${fmt(p.standardTimer(omfang, dato))} t`} value={timer} onChange={(e) => setTimer(e.target.value)} className={`${felt} w-20`} />
      <button type="submit" className="knapp knapp-primær">
        Legg til
      </button>
      <button type="button" onClick={() => setÅpen(false)} className="text-sm text-text-secondary hover:underline">
        Avbryt
      </button>
    </form>
  );
}

// --- Ukekalender (Outlook-lignende rutenett) ---

const TIME_PX = 56;
const DAGNAVN = ["Mandag", "Tirsdag", "Onsdag", "Torsdag", "Fredag"];

type SkjemaProps = {
  planProsjekter: Project[];
  andreProsjekter: Project[];
  nyttProsjekt: () => void;
  sistOpprettet: string | null;
  leggTil: (prosjektId: string, omfang: "uke" | "dag", dato: string, timer: number) => void;
  standardTimer: (omfang: "uke" | "dag", dato: string) => number;
};

/**
 * Ukevisning som en kalender: dagene som kolonner og timer nedover fra 08:00.
 * Dra et prosjekt inn i en dag (dagsblokk) eller i «Hele uka»-raden øverst
 * (ukeblokk, som heldagsraden i Outlook). Blokkene stables i rekkefølge
 * nedover dagen; dra i nederste kant for å endre lengden i halvtimer.
 */
function UkeKalender(p: {
  uker: Ukestatus[];
  valgt: string;
  velg: (mandag: string) => void;
  idag: string;
  blokker: PlanBlokk[];
  perDag: Map<string, PlanlagtPåDag[]>;
  fravær: Map<string, number>;
  prosjekter: Project[];
  navn: (id: string) => string;
  endre: (id: string, endring: Partial<PlanBlokk>) => void;
  slett: (id: string) => void;
  skjema: SkjemaProps;
}) {
  const i = p.uker.findIndex((u) => u.mandag === p.valgt);
  const uke = p.uker[i];
  const dager = [0, 1, 2, 3, 4].map((d) => leggTilDagerISO(uke.mandag, d));
  const ukeblokker = p.blokker.filter((b) => b.omfang === "uke" && b.dato === uke.mandag);
  const kanPlanlegges = uke.tilgjengeligeFramover > 0;
  const { setNodeRef: ukeRef, isOver: overUke } = useDroppable({
    id: `uke:${uke.mandag}`,
    data: { omfang: "uke", dato: uke.mandag } satisfies DropData,
    disabled: !kanPlanlegges,
  });
  const drar = useDndContext().active !== null;

  const planlagtPerDag = dager.map((d) => sum(p.perDag.get(d) ?? []));
  const timerHøyde = Math.max(7.5, ...planlagtPerDag);

  return (
    <section aria-label={`Kalender, uke ${uke.ukenr}`} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button className="knapp knapp-sekundær px-2.5" onClick={() => p.velg(p.uker[i - 1].mandag)} disabled={i <= 0} aria-label="Forrige uke">
            ←
          </button>
          <button className="knapp knapp-sekundær px-2.5" onClick={() => p.velg(p.uker[i + 1].mandag)} disabled={i >= p.uker.length - 1} aria-label="Neste uke">
            →
          </button>
          {i > 0 && (
            <button className="knapp knapp-sekundær" onClick={() => p.velg(p.uker[0].mandag)}>
              {p.uker[0].tid === "nå" ? "Denne uka" : `Til uke ${p.uker[0].ukenr}`}
            </button>
          )}
          <h2 className="ml-1 text-lg font-semibold tracking-tight">
            Uke {uke.ukenr} <span className="font-normal text-text-secondary">· {ukeEtikett(uke.mandag)}</span>
          </h2>
        </div>
        <div className="text-sm">
          <UkeStatusTekst uke={uke} />
          {kanPlanlegges && <span className="ml-3 text-text-secondary">fakturerbart {prosent(uke.planlagtFakturerbartFramover / uke.tilgjengeligeFramover)}</span>}
        </div>
      </div>

      {/* Ukestripe: alle uker i perioden, rød prikk = ledig tid. */}
      {/* relative: ellers plasseres sr-only-tekstene i knappene etter hele siden og gjør den bredere. */}
      <div className="relative flex gap-1.5 overflow-x-auto pb-1" role="group" aria-label="Velg uke">
        {p.uker.map((u) => (
          <button
            key={u.mandag}
            onClick={() => p.velg(u.mandag)}
            aria-pressed={u.mandag === uke.mandag}
            className={`flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
              u.mandag === uke.mandag ? "border-brand bg-brand-soft text-brand-tekst" : "border-surface-border bg-surface-card text-text-secondary"
            }`}
          >
            <span className="h-2 w-2 rounded-full" style={{ background: u.uplanlagt > 0 ? "var(--status-critical)" : u.tilgjengeligeFramover > 0 ? "var(--status-good)" : "var(--text-secondary)" }} aria-hidden="true" />
            Uke {u.ukenr}
            <span className="sr-only">{u.uplanlagt > 0 ? `, ${fmt(u.uplanlagt)} timer ledig` : u.tilgjengeligeFramover > 0 ? ", fullt planlagt" : ", ingen arbeidstid"}</span>
          </button>
        ))}
      </div>

      <div className="kort overflow-x-auto">
        <div className="min-w-[640px]">
          {/* Dagoverskrifter */}
          <div className="grid grid-cols-[3.5rem_repeat(5,minmax(0,1fr))] border-b border-surface-border">
            <div />
            {dager.map((d, n) => {
              const tilgj = tilgjengeligeTimerPåDag(d, p.fravær);
              const fri = Math.max(0, tilgj - planlagtPerDag[n]);
              const dag = merkedag(d);
              return (
                <div key={d} className={`border-l border-surface-border px-2 py-2 ${d === p.idag ? "bg-brand-soft" : ""}`}>
                  <div className="text-xs font-medium text-text-secondary">{DAGNAVN[n]}</div>
                  <div className={`text-lg font-semibold ${d === p.idag ? "text-brand-tekst" : ""}`}>{Number(d.slice(8))}.</div>
                  {dag && <MerkedagTekst dag={dag} />}
                  <div className="text-xs" style={{ color: d >= p.idag && fri > 0 ? "var(--status-critical)" : "var(--text-secondary)" }}>
                    {d < p.idag ? "passert" : tilgj === 0 ? (dag?.rød ? "rød dag" : "fri") : fri > 0 ? `${fmt(fri)} t ledig` : "✓ full"}
                  </div>
                </div>
              );
            })}
          </div>

          {/* «Hele uka»-raden (som heldagsraden i Outlook) */}
          <div className="grid grid-cols-[3.5rem_1fr] border-b border-surface-border">
            <div className="px-2 py-2 text-[11px] leading-tight text-text-secondary">Hele uka</div>
            <div
              ref={ukeRef}
              aria-label={`Hele uke ${uke.ukenr}`}
              className="flex min-h-12 flex-wrap items-center gap-2 border-l border-surface-border px-2 py-2 transition"
              style={slippStil(overUke, drar && kanPlanlegges)}
            >
              {ukeblokker.map((b) => (
                <BlokkChip key={b.id} blokk={b} navn={p.navn(b.prosjektId)} farge={prosjektFarge(b.prosjektId, p.prosjekter)} endre={p.endre} slett={p.slett} />
              ))}
              {drar && kanPlanlegges ? (
                <span className="text-xs font-semibold text-brand-tekst">Slipp her for å fordele timene over uka</span>
              ) : (
                ukeblokker.length === 0 && (
                  <span className="text-xs text-text-secondary">{kanPlanlegges ? "Dra et prosjekt hit for å fordele timene over uka" : "Ingen arbeidstid å planlegge denne uka"}</span>
                )
              )}
            </div>
          </div>

          {/* Timerutenett */}
          <div className="grid grid-cols-[3.5rem_repeat(5,minmax(0,1fr))]">
            <div className="relative" style={{ height: timerHøyde * TIME_PX }}>
              {Array.from({ length: Math.ceil(timerHøyde) }, (_, h) => (
                <div key={h} className={`absolute right-2 text-[11px] tabular-nums text-text-secondary ${h === 0 ? "translate-y-1" : "-translate-y-1/2"}`} style={{ top: h * TIME_PX }}>
                  {`${String(8 + h).padStart(2, "0")}:00`}
                </div>
              ))}
            </div>
            {dager.map((d, n) => (
              <DagKolonne
                key={d}
                dato={d}
                dagnavn={`${DAGNAVN[n]} ${Number(d.slice(8))}.`}
                idag={p.idag}
                høyde={timerHøyde}
                tilgjengelig={tilgjengeligeTimerPåDag(d, p.fravær)}
                planlagt={p.perDag.get(d) ?? []}
                blokker={p.blokker}
                navn={p.navn}
                prosjekter={p.prosjekter}
                endre={p.endre}
                slett={p.slett}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <LeggTilSkjema uke={uke} dager={dager} idag={p.idag} fravær={p.fravær} {...p.skjema} />
        <span className="text-xs text-text-secondary">Skraverte blokker kommer fra «Hele uka». Dra i nederste kant av en blokk for å endre lengden.</span>
      </div>
    </section>
  );
}

function DagKolonne(p: {
  dato: string;
  dagnavn: string;
  idag: string;
  høyde: number;
  tilgjengelig: number;
  planlagt: PlanlagtPåDag[];
  blokker: PlanBlokk[];
  navn: (id: string) => string;
  prosjekter: Project[];
  endre: (id: string, endring: Partial<PlanBlokk>) => void;
  slett: (id: string) => void;
}) {
  const passert = p.dato < p.idag;
  const kanPlanlegges = !passert && p.tilgjengelig > 0;
  const { setNodeRef, isOver } = useDroppable({
    id: `dag:${p.dato}`,
    data: { omfang: "dag", dato: p.dato } satisfies DropData,
    disabled: !kanPlanlegges,
  });

  const drar = useDndContext().active !== null;

  // Ukeplanens andel først (skravert, ikke flyttbar), så dagens egne blokker.
  const blokkMap = new Map(p.blokker.map((b) => [b.id, b]));
  const fraUka = p.planlagt.filter((x) => blokkMap.get(x.blokkId)?.omfang === "uke");
  const egne = p.blokker.filter((b) => b.omfang === "dag" && b.dato === p.dato);
  const plassert: { nøkkel: string; prosjektId: string; timer: number; start: number; blokk?: PlanBlokk }[] = [];
  let start = 0;
  for (const x of fraUka) {
    plassert.push({ nøkkel: `u-${x.blokkId}`, prosjektId: x.prosjektId, timer: x.timer, start });
    start += x.timer;
  }
  for (const b of egne) {
    plassert.push({ nøkkel: b.id, prosjektId: b.prosjektId, timer: b.timer, start, blokk: b });
    start += b.timer;
  }
  const fri = Math.max(0, p.tilgjengelig - start);

  return (
    <div
      ref={setNodeRef}
      role="group"
      aria-label={p.dagnavn}
      className="relative border-l border-surface-border"
      style={{
        height: p.høyde * TIME_PX,
        backgroundColor: !kanPlanlegges ? "var(--surface-sunken)" : undefined,
        backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent ${TIME_PX - 1}px, var(--grid) ${TIME_PX - 1}px, var(--grid) ${TIME_PX}px)`,
        // Ledig tid har sin egen stiplede ramme, så kolonnen trenger den bare når dagen er full.
        ...slippStil(isOver, drar && kanPlanlegges && fri <= 0),
      }}
    >
      {plassert.map((x) =>
        x.blokk ? (
          <KalenderBlokk key={x.nøkkel} blokk={x.blokk} start={x.start} navn={p.navn(x.prosjektId)} farge={prosjektFarge(x.prosjektId, p.prosjekter)} endre={p.endre} slett={p.slett} />
        ) : (
          <div
            key={x.nøkkel}
            className="absolute inset-x-1 overflow-hidden rounded-md border px-2 py-1 text-[11px]"
            style={{
              top: x.start * TIME_PX + 1,
              height: x.timer * TIME_PX - 2,
              borderColor: prosjektFarge(x.prosjektId, p.prosjekter),
              background: `repeating-linear-gradient(45deg, color-mix(in srgb, ${prosjektFarge(x.prosjektId, p.prosjekter)} 12%, var(--surface-card)) 0 6px, var(--surface-card) 6px 12px)`,
            }}
            title={`${p.navn(x.prosjektId)} — fra planen for hele uka`}
          >
            <div className="truncate font-medium">{p.navn(x.prosjektId)}</div>
            <div className="text-text-secondary">
              {fmt(x.timer)} t · ukeplan
            </div>
          </div>
        ),
      )}
      {kanPlanlegges && fri > 0 && (
        <div
          className="absolute inset-x-1 flex flex-col items-center rounded-md border border-dashed pt-1 text-center text-[11px] font-medium"
          style={{
            top: start * TIME_PX + 2,
            height: fri * TIME_PX - 4,
            borderColor: drar ? "var(--brand)" : "var(--status-critical)",
            color: isOver ? "var(--foreground)" : drar ? "var(--brand-tekst)" : "var(--status-critical)",
            background: isOver ? "color-mix(in srgb, var(--brand) 40%, var(--surface-card))" : drar ? "var(--brand-soft)" : "var(--status-critical-bg)",
          }}
        >
          {fmt(fri)} t ledig
          {fri >= 1 && <span className={drar ? "font-semibold" : "font-normal text-text-secondary"}>{drar ? "Slipp her" : "Dra et prosjekt hit"}</span>}
        </div>
      )}
      {!kanPlanlegges && <div className="absolute inset-x-0 top-2 text-center text-[11px] text-text-secondary">{passert ? "Passert" : (merkedag(p.dato)?.navn ?? "Fri")}</div>}
    </div>
  );
}

function klokke(timer: number): string {
  const min = Math.round((8 + timer) * 60);
  return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
}

function KalenderBlokk(p: {
  blokk: PlanBlokk;
  start: number;
  navn: string;
  farge: string;
  endre: (id: string, endring: Partial<PlanBlokk>) => void;
  slett: (id: string) => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `blokk:${p.blokk.id}`,
    data: { type: "blokk", blokk: p.blokk } satisfies DragData,
    disabled: p.blokk.id.startsWith("ny-"),
  });
  // Forhåndsvisning mens man drar i nederste kant; lagres når man slipper.
  const [forhånd, setForhånd] = useState<number | null>(null);
  const timer = forhånd ?? p.blokk.timer;

  function startEndring(e: React.PointerEvent) {
    e.preventDefault();
    e.stopPropagation();
    const startY = e.clientY;
    const startTimer = p.blokk.timer;
    const mål = e.currentTarget as HTMLElement;
    mål.setPointerCapture(e.pointerId);
    let siste = startTimer;
    const flytt = (ev: PointerEvent) => {
      siste = Math.max(0.5, Math.round((startTimer + (ev.clientY - startY) / TIME_PX) * 2) / 2);
      setForhånd(siste);
    };
    const slipp = () => {
      mål.removeEventListener("pointermove", flytt);
      mål.removeEventListener("pointerup", slipp);
      setForhånd(null);
      if (siste !== startTimer) p.endre(p.blokk.id, { timer: siste });
    };
    mål.addEventListener("pointermove", flytt);
    mål.addEventListener("pointerup", slipp);
  }

  return (
    <div
      className="absolute inset-x-1 overflow-hidden rounded-md text-[11px] shadow-sm"
      style={{
        top: p.start * TIME_PX + 1,
        height: timer * TIME_PX - 2,
        background: `color-mix(in srgb, ${p.farge} 18%, var(--surface-card))`,
        borderLeft: `4px solid ${p.farge}`,
        opacity: isDragging ? 0.4 : 1,
      }}
    >
      <div ref={setNodeRef} {...listeners} {...attributes} className="h-full cursor-grab px-2 py-1 active:cursor-grabbing" title="Dra for å flytte" aria-label={`Flytt ${p.navn}, ${fmt(timer)} timer`}>
        <div className="flex items-center gap-1 pr-4 font-semibold">
          <Håndtak className="h-3 w-2 text-text-secondary" />
          <span className="truncate">{p.navn}</span>
        </div>
        <div className="tabular-nums text-text-secondary">
          {klokke(p.start)}–{klokke(p.start + timer)} · {fmt(timer)} t
        </div>
      </div>
      <button
        onClick={() => p.slett(p.blokk.id)}
        className="absolute right-1 top-1 rounded px-1 leading-4 text-text-secondary hover:bg-surface-card"
        aria-label={`Fjern ${p.navn}`}
      >
        ✕
      </button>
      <span
        onPointerDown={startEndring}
        className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize"
        style={{ background: `linear-gradient(transparent, ${p.farge})`, touchAction: "none" }}
        title="Dra for å endre lengden"
        aria-hidden="true"
      />
      {/* Tastaturalternativ til å dra i kanten (PRD FR-4). */}
      <span className="sr-only">
        <button onClick={() => p.endre(p.blokk.id, { timer: p.blokk.timer + 0.5 })}>Legg til en halvtime på {p.navn}</button>
        <button onClick={() => p.endre(p.blokk.id, { timer: Math.max(0.5, p.blokk.timer - 0.5) })}>Trekk fra en halvtime på {p.navn}</button>
      </span>
    </div>
  );
}

/** Navnet på en rød dag (i rødt), julaften eller nyttårsaften. */
function MerkedagTekst({ dag, className = "" }: { dag: Merkedag; className?: string }) {
  return (
    <span className={`text-xs font-medium ${className}`} style={{ color: dag.rød ? "var(--status-critical)" : "var(--brand-tekst)" }}>
      {dag.navn}
    </span>
  );
}

/** Ledig tid, fullt planlagt, eller ingen arbeidstid igjen i uka. */
function UkeStatusTekst({ uke }: { uke: Ukestatus }) {
  if (uke.uplanlagt > 0) {
    return (
      <span className="font-medium" style={{ color: "var(--status-critical)" }}>
        ! {fmt(uke.uplanlagt)} t ledig
      </span>
    );
  }
  return <span className="text-text-secondary">{uke.tilgjengeligeFramover > 0 ? "✓ Fullt planlagt" : "Ingen arbeidstid"}</span>;
}

// --- Hjelpere ---

/** Viser hvor man kan slippe: stiplet ramme mens man drar, fylt når man er over. */
function slippStil(over: boolean, kanSlippes: boolean): React.CSSProperties {
  if (over) return { backgroundColor: "var(--brand-soft)", outline: "2px solid var(--brand)", outlineOffset: -2 };
  return kanSlippes ? { outline: "2px dashed var(--brand)", outlineOffset: -2 } : {};
}

function sum(xs: { timer: number }[]): number {
  return xs.reduce((s, x) => s + x.timer, 0);
}
function halvtime(t: number): number {
  return Math.max(0.5, Math.round(t * 2) / 2);
}
function fmt(t: number): string {
  return t.toLocaleString("nb-NO", { maximumFractionDigits: 1 });
}
function prosent(x: number): string {
  return `${(x * 100).toLocaleString("nb-NO", { maximumFractionDigits: 1 })} %`;
}
function dagerMellom(fra: string, til: string): number {
  return Math.round((new Date(`${til}T00:00:00`).getTime() - new Date(`${fra}T00:00:00`).getTime()) / 86_400_000);
}
function ukeEtikett(mandag: string): string {
  const fredag = leggTilDagerISO(mandag, 4);
  const m1 = Number(mandag.slice(5, 7)) - 1;
  const m2 = Number(fredag.slice(5, 7)) - 1;
  const d1 = Number(mandag.slice(8));
  const d2 = Number(fredag.slice(8));
  return m1 === m2 ? `${d1}.–${d2}. ${KORT_MÅNED[m2]}` : `${d1}. ${KORT_MÅNED[m1]}–${d2}. ${KORT_MÅNED[m2]}`;
}
