"use client";

// Dagsrammen (PRD §4.3, UJ-2): en ramme på 7,5 timer som fylles ved å dra
// prosjektblokker inn og gjøre dem større eller mindre i halvtimer — ved å
// dra i høyre kant, eller med −/+ (tastatur). Føringer fra integrasjoner
// vises som låste blokker (FR-8).

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { prosjektFarge } from "@/lib/farger";
import { NyttProsjektSkjema } from "@/components/NyttProsjekt";
import type { Portfolio, Project, TimeEntry, TimeEntryType } from "@/lib/types";

const RAMME = 7.5;

interface Blokk {
  nøkkel: string;
  id?: string;
  type: TimeEntryType;
  prosjektId: string | null;
  timer: number;
  sendStatus?: TimeEntry["sendStatus"];
  sendFeil?: string;
}

type Kilde = { type: TimeEntryType; prosjektId: string | null; navn: string };

interface Props {
  konsulentId: string;
  dato: string;
  kanFøres: boolean;
  tilgjengelig: number;
  prosjekter: Project[];
  mineProsjekter: Project[];
  porteføljer: Portfolio[];
  føringer: TimeEntry[];
  plan: { prosjektId: string; timer: number }[];
}

export function DagRamme(props: Props) {
  const { konsulentId, dato, kanFøres, plan } = props;
  // Prosjekter som tilstand, så nye prosjekter (PRD FR-25) og prosjekter
  // hentet fra «Flere prosjekter» kan brukes uten omlasting.
  const [prosjekter, setProsjekter] = useState(props.prosjekter);
  const [mineIder, setMineIder] = useState(() => new Set(props.mineProsjekter.map((p) => p.id)));
  const [nyttÅpent, setNyttÅpent] = useState(false);
  const router = useRouter();
  const låste = props.føringer.filter((e) => e.kilde);
  const [blokker, setBlokker] = useState<Blokk[]>(() =>
    props.føringer
      .filter((e) => !e.kilde)
      .map((e) => ({ nøkkel: e.id, id: e.id, type: e.type, prosjektId: e.prosjektId, timer: e.timer, sendStatus: e.sendStatus, sendFeil: e.sendFeil })),
  );
  const [endret, setEndret] = useState(false);
  const [lagrer, setLagrer] = useState(false);
  const [melding, setMelding] = useState<{ ok: boolean; tekst: string } | null>(null);
  const [drar, setDrar] = useState<Kilde | null>(null);

  const prosjektMap = new Map(prosjekter.map((p) => [p.id, p]));
  const kilder: Kilde[] = [
    ...prosjekter.filter((p) => p.fakturerbar && mineIder.has(p.id)).map((p) => ({ type: "fakturerbar" as const, prosjektId: p.id, navn: p.navn })),
    { type: "internt", prosjektId: null, navn: "Internt" },
    { type: "ferie", prosjektId: null, navn: "Ferie" },
    { type: "sykdom", prosjektId: null, navn: "Sykdom" },
  ];
  const andre = prosjekter.filter((p) => p.fakturerbar && !mineIder.has(p.id)).sort((a, b) => a.navn.localeCompare(b.navn, "no"));
  function tilDagen(p: Project) {
    setMineIder((m) => new Set(m).add(p.id));
    leggTil({ type: "fakturerbar", prosjektId: p.id, navn: p.navn });
  }
  const navn = (b: { type: TimeEntryType; prosjektId: string | null }) =>
    b.type === "fakturerbar" ? (prosjektMap.get(b.prosjektId ?? "")?.navn ?? "Ukjent prosjekt") : b.type === "internt" ? "Internt" : b.type === "ferie" ? "Ferie" : "Sykdom";
  const farge = (b: { type: TimeEntryType; prosjektId: string | null }) =>
    b.type === "fakturerbar" ? prosjektFarge(b.prosjektId, prosjekter) : "var(--series-nøytral)";

  const sumLåst = låste.reduce((s, e) => s + e.timer, 0);
  const sum = sumLåst + blokker.reduce((s, b) => s + b.timer, 0);
  const skala = Math.max(RAMME, sum);
  const igjen = RAMME - sum;

  function oppdater(fn: (b: Blokk[]) => Blokk[]) {
    setBlokker(fn);
    setEndret(true);
    setMelding(null);
  }

  function leggTil(k: Kilde, timer?: number) {
    const standard = timer ?? Math.max(0.5, Math.round(Math.max(igjen, 1) * 2) / 2);
    oppdater((bs) => {
      const finnes = bs.find((b) => b.type === k.type && (k.type !== "fakturerbar" || b.prosjektId === k.prosjektId));
      if (finnes) return bs.map((b) => (b === finnes ? { ...b, timer: b.timer + standard } : b));
      return [...bs, { nøkkel: `ny-${Date.now()}-${Math.random()}`, type: k.type, prosjektId: k.prosjektId, timer: standard }];
    });
  }

  function settTimer(nøkkel: string, timer: number) {
    oppdater((bs) => bs.map((b) => (b.nøkkel === nøkkel ? { ...b, timer: Math.max(0.5, Math.min(24, timer)) } : b)));
  }

  function brukPlan() {
    oppdater((bs) => {
      let ny = [...bs];
      for (const p of plan) {
        const prosjekt = prosjektMap.get(p.prosjektId);
        const type: TimeEntryType = prosjekt?.fakturerbar ? "fakturerbar" : "internt";
        const timer = Math.max(0.5, Math.round(p.timer * 2) / 2);
        const finnes = ny.find((b) => b.type === type && (type !== "fakturerbar" || b.prosjektId === p.prosjektId));
        if (finnes) ny = ny.map((b) => (b === finnes ? { ...b, timer: b.timer + timer } : b));
        else ny.push({ nøkkel: `plan-${p.prosjektId}`, type, prosjektId: type === "fakturerbar" ? p.prosjektId : null, timer });
      }
      return ny;
    });
  }

  async function lagre() {
    setLagrer(true);
    setMelding(null);
    try {
      const res = await fetch(`/api/consultants/${konsulentId}/dag/${dato}`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ blokker: blokker.map(({ id, type, prosjektId, timer }) => ({ id, type, prosjektId, timer })) }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMelding({ ok: false, tekst: data.feil ?? "Kunne ikke lagre dagen." });
        return;
      }
      setBlokker(
        (data.føringer as TimeEntry[])
          .filter((e) => !e.kilde)
          .map((e) => ({ nøkkel: e.id, id: e.id, type: e.type, prosjektId: e.prosjektId, timer: e.timer, sendStatus: e.sendStatus, sendFeil: e.sendFeil })),
      );
      setEndret(false);
      const tx = data.tripletex as { sendt: number; ikkeSendt: { feil: string }[] } | null;
      setMelding(
        tx && tx.ikkeSendt.length > 0
          ? { ok: false, tekst: `Lagret, men ${tx.ikkeSendt.length} føring(er) ble ikke sendt til Tripletex: ${tx.ikkeSendt[0].feil}` }
          : { ok: true, tekst: tx ? `Lagret ✓ og sendt til Tripletex (${tx.sendt}).` : "Lagret ✓" },
      );
      router.refresh();
    } finally {
      setLagrer(false);
    }
  }

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
    useSensor(KeyboardSensor),
  );

  if (!kanFøres) {
    return <p className="text-text-secondary">Du kan ikke føre timer på denne dagen (fram i tid eller et annet år).</p>;
  }

  return (
    <DndContext
      id="dagramme"
      sensors={sensors}
      onDragStart={(e) => setDrar(e.active.data.current as Kilde)}
      onDragCancel={() => setDrar(null)}
      onDragEnd={({ active, over }) => {
        setDrar(null);
        if (over) leggTil(active.data.current as Kilde);
      }}
    >
      <div className="space-y-4">
        <div>
          <h2 className="mb-2 text-sm font-medium">Dra inn i dagen</h2>
          <ul className="flex flex-wrap gap-2">
            {kilder.map((k) => (
              <li key={`${k.type}:${k.prosjektId}`}>
                <KildeChip kilde={k} farge={farge(k)} leggTil={() => leggTil(k)} />
              </li>
            ))}
            {andre.length > 0 && (
              <li>
                <label className="sr-only" htmlFor="flere-prosjekter">Annet prosjekt</label>
                <select
                  id="flere-prosjekter"
                  className="felt rounded-full"
                  value=""
                  onChange={(e) => {
                    const p = andre.find((x) => x.id === e.target.value);
                    if (p) tilDagen(p);
                  }}
                >
                  <option value="">Flere prosjekter …</option>
                  {andre.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.navn} · {p.kunde}
                    </option>
                  ))}
                </select>
              </li>
            )}
            <li>
              <button onClick={() => setNyttÅpent((v) => !v)} aria-expanded={nyttÅpent} className="knapp rounded-full bg-brand-soft py-1.5 text-brand-tekst">
                + Nytt prosjekt
              </button>
            </li>
          </ul>
          {nyttÅpent && (
            <NyttProsjektSkjema
              porteføljer={props.porteføljer}
              avbryt={() => setNyttÅpent(false)}
              opprettet={(p) => {
                setProsjekter((ps) => [...ps, p]);
                setNyttÅpent(false);
                if (p.fakturerbar) tilDagen(p);
                else leggTil({ type: "internt", prosjektId: null, navn: "Internt" });
              }}
            />
          )}
        </div>

        <Ramme
          skala={skala}
          låste={låste.map((e) => ({ nøkkel: e.id, navn: `${navn(e)} (${e.kilde === "clockify" ? "Clockify" : "Tripletex"})`, timer: e.timer, farge: farge(e) }))}
          blokker={blokker}
          navn={navn}
          farge={farge}
          settTimer={settTimer}
        />

        <p className="text-sm" aria-live="polite">
          <strong className="tabular-nums">{fmt(sum)} t</strong> ført av {fmt(RAMME)} t
          {igjen > 0 ? <span className="text-text-secondary"> — {fmt(igjen)} t igjen</span> : igjen < 0 ? <span className="text-text-secondary"> — {fmt(-igjen)} t over</span> : " ✓"}
          {props.tilgjengelig < RAMME && <span className="text-text-secondary"> (tilgjengelig denne dagen: {fmt(props.tilgjengelig)} t)</span>}
        </p>

        <ul className="divide-y divide-surface-border rounded-lg border border-surface-border">
          {låste.map((e) => (
            <li key={e.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm text-text-secondary">
              <span>🔒 {navn(e)} · fra {e.kilde === "clockify" ? "Clockify" : "Tripletex"} (rettes der)</span>
              <span className="tabular-nums">{fmt(e.timer)} t</span>
            </li>
          ))}
          {blokker.map((b) => (
            <li key={b.nøkkel} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
              <span className="inline-flex items-center gap-2">
                <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: farge(b) }} aria-hidden="true" />
                {navn(b)}
                {b.sendStatus === "sendt" && !endret && <span className="text-xs text-text-secondary">sendt til Tripletex</span>}
                {b.sendStatus === "ikke-sendt" && (
                  <span className="text-xs" style={{ color: "var(--status-critical)" }} title={b.sendFeil}>
                    ! ikke sendt: {b.sendFeil}
                  </span>
                )}
              </span>
              <span className="inline-flex items-center gap-1">
                <button className="rounded px-2 hover:bg-background disabled:opacity-40" onClick={() => settTimer(b.nøkkel, b.timer - 0.5)} disabled={b.timer <= 0.5} aria-label={`Trekk fra en halvtime på ${navn(b)}`}>
                  −
                </button>
                <span className="w-12 text-center tabular-nums">{fmt(b.timer)} t</span>
                <button className="rounded px-2 hover:bg-background" onClick={() => settTimer(b.nøkkel, b.timer + 0.5)} aria-label={`Legg til en halvtime på ${navn(b)}`}>
                  +
                </button>
                <button className="ml-1 rounded px-2 text-text-secondary hover:bg-background" onClick={() => oppdater((bs) => bs.filter((x) => x.nøkkel !== b.nøkkel))} aria-label={`Fjern ${navn(b)}`}>
                  ✕
                </button>
              </span>
            </li>
          ))}
          {blokker.length === 0 && låste.length === 0 && <li className="px-3 py-3 text-sm text-text-secondary">Ingen timer ført ennå.</li>}
        </ul>

        <div className="flex flex-wrap items-center gap-3">
          {plan.length > 0 && blokker.length === 0 && (
            <button onClick={brukPlan} className="knapp knapp-sekundær">
              Bruk planen for dagen
            </button>
          )}
          <button
            onClick={lagre}
            disabled={lagrer || !endret}
            className="knapp knapp-primær"
          >
            {lagrer ? "Lagrer …" : "Lagre dagen"}
          </button>
          {endret && <span className="text-sm text-text-secondary">Ulagrede endringer</span>}
          {melding && (
            <span role="status" className="text-sm" style={{ color: melding.ok ? "var(--status-good)" : "var(--status-critical)" }}>
              {melding.tekst}
            </span>
          )}
        </div>
      </div>
      <DragOverlay dropAnimation={null}>
        {drar && <div className="rounded-md bg-surface-card px-3 py-1.5 text-sm font-medium shadow-lg ring-2 ring-brand">{drar.navn}</div>}
      </DragOverlay>
    </DndContext>
  );
}

function KildeChip({ kilde, farge, leggTil }: { kilde: Kilde; farge: string; leggTil: () => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: `kilde:${kilde.type}:${kilde.prosjektId}`, data: kilde });
  return (
    <span className="inline-flex items-center rounded-full border border-surface-border bg-surface-card shadow-sm" style={{ opacity: isDragging ? 0.4 : 1 }}>
      <span ref={setNodeRef} {...listeners} {...attributes} className="inline-flex cursor-grab items-center gap-2 py-1.5 pl-3 pr-2 text-sm" aria-label={`Dra ${kilde.navn} inn i dagen`}>
        <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: farge }} aria-hidden="true" />
        {kilde.navn}
      </span>
      <button onClick={leggTil} className="rounded-r-full border-l border-surface-border px-2 py-1.5 text-sm hover:bg-background" aria-label={`Legg ${kilde.navn} til dagen`}>
        +
      </button>
    </span>
  );
}

function Ramme(p: {
  skala: number;
  låste: { nøkkel: string; navn: string; timer: number; farge: string }[];
  blokker: Blokk[];
  navn: (b: Blokk) => string;
  farge: (b: Blokk) => string;
  settTimer: (nøkkel: string, timer: number) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: "dagramme" });
  const ref = useRef<HTMLDivElement | null>(null);
  const halvtimer = Math.round(RAMME * 2);

  // Dra i høyre kant av en blokk for å endre lengden i halvtimer.
  function startEndring(e: React.PointerEvent, b: Blokk) {
    e.preventDefault();
    const bredde = ref.current?.getBoundingClientRect().width ?? 1;
    const startX = e.clientX;
    const startTimer = b.timer;
    const mål = e.currentTarget as HTMLElement;
    mål.setPointerCapture(e.pointerId);
    const flytt = (ev: PointerEvent) => {
      const delta = ((ev.clientX - startX) / bredde) * p.skala;
      p.settTimer(b.nøkkel, Math.round((startTimer + delta) * 2) / 2);
    };
    const slipp = () => {
      mål.removeEventListener("pointermove", flytt);
      mål.removeEventListener("pointerup", slipp);
    };
    mål.addEventListener("pointermove", flytt);
    mål.addEventListener("pointerup", slipp);
  }

  return (
    <div
      ref={(el) => {
        setNodeRef(el);
        ref.current = el;
      }}
      className="relative h-16 w-full overflow-hidden rounded-lg border-2 border-dashed"
      style={{ borderColor: isOver ? "var(--brand)" : "var(--surface-border)", background: isOver ? "var(--brand-soft)" : "var(--surface-card)" }}
      aria-label="Dagsramme, 7,5 timer"
    >
      {/* Halvtimesmarkeringer; hel time = tydeligere strek. */}
      {Array.from({ length: halvtimer - 1 }, (_, i) => (
        <div key={i} className="absolute top-0 h-full" style={{ left: `${((i + 1) / 2 / p.skala) * 100}%`, width: 1, background: "var(--grid)", opacity: i % 2 === 1 ? 1 : 0.5 }} aria-hidden="true" />
      ))}
      <div className="absolute inset-0 flex gap-[2px] p-1">
        {p.låste.map((l) => (
          <div key={l.nøkkel} className="flex items-center overflow-hidden rounded-md px-2 text-xs font-medium" style={{ width: `${(l.timer / p.skala) * 100}%`, background: "var(--background)", border: `2px dashed ${l.farge}` }} title={l.navn}>
            <span className="truncate">🔒 {l.navn} · {fmt(l.timer)} t</span>
          </div>
        ))}
        {p.blokker.map((b) => (
          <div key={b.nøkkel} className="relative flex items-center overflow-hidden rounded-md px-2 text-xs font-medium" style={{ width: `${(b.timer / p.skala) * 100}%`, background: `color-mix(in srgb, ${p.farge(b)} 22%, var(--surface-card))`, borderLeft: `4px solid ${p.farge(b)}` }}>
            <span className="truncate">
              {p.navn(b)} · {fmt(b.timer)} t
            </span>
            <span
              onPointerDown={(e) => startEndring(e, b)}
              className="absolute right-0 top-0 h-full w-3 cursor-ew-resize"
              style={{ background: `linear-gradient(90deg, transparent, ${p.farge(b)})`, touchAction: "none" }}
              aria-hidden="true"
              title="Dra for å endre lengden"
            />
          </div>
        ))}
      </div>
      {/* Markering der 7,5 t slutter når dagen er fylt utover rammen. */}
      {p.skala > RAMME && <div className="absolute top-0 h-full w-0.5" style={{ left: `${(RAMME / p.skala) * 100}%`, background: "var(--foreground)" }} aria-hidden="true" />}
    </div>
  );
}

function fmt(t: number): string {
  return t.toLocaleString("nb-NO", { maximumFractionDigits: 1 });
}
