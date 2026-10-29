"use client";

import { useMemo, useState } from "react";
import { StatusBadge } from "@/components/StatusBadge";
import { UtilizationMeter } from "@/components/UtilizationMeter";
import type {
  Consultant,
  PlanValg,
  PlannedWork,
  Project,
  TimeEntry,
  TimeEntryType,
  UtilizationSnapshot,
} from "@/lib/types";

const TIMER_VALG = Array.from({ length: 16 }, (_, i) => (i + 1) * 0.5); // 0.5 .. 8.0
const TYPE_LABEL: Record<TimeEntryType, string> = {
  fakturerbar: "Fakturerbar",
  internt: "Internt",
  ferie: "Ferie",
  sykdom: "Sykdom",
};

interface Props {
  konsulent: Consultant;
  initialSnapshot: UtilizationSnapshot;
  initialPlan: PlannedWork | null;
  prosjekter: Project[];
  initialHistorikk: TimeEntry[];
  kommendeMåned: string;
  asOfDate: string;
}

export function KonsulentDashboard({
  konsulent,
  initialSnapshot,
  initialPlan,
  prosjekter,
  initialHistorikk,
  kommendeMåned,
  asOfDate,
}: Props) {
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const [historikk, setHistorikk] = useState(initialHistorikk);
  const fakturerbareProsjekter = useMemo(() => prosjekter.filter((p) => p.fakturerbar), [prosjekter]);
  const prosjektNavn = (id: string | null) =>
    id ? prosjekter.find((p) => p.id === id)?.navn ?? id : "—";

  // --- Hint + valgfri LLM-omformulering ---
  const [hintTekst, setHintTekst] = useState(snapshot.hint);
  const [hintKilde, setHintKilde] = useState<"mal" | "llm">("mal");
  const [lasterHint, setLasterHint] = useState(false);

  async function friskHint() {
    setLasterHint(true);
    try {
      const res = await fetch("/api/hint/rephrase", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tekst: snapshot.hint }),
      });
      const data = await res.json();
      setHintTekst(data.tekst ?? snapshot.hint);
      setHintKilde(data.kilde ?? "mal");
    } finally {
      setLasterHint(false);
    }
  }

  // --- Planlegging (valgknapp-flyt) ---
  const [planValg, setPlanValg] = useState<PlanValg[]>(
    initialPlan?.valg ?? (fakturerbareProsjekter[0] ? [{ prosjektId: fakturerbareProsjekter[0].id, timerPerDag: 2 }] : []),
  );
  const [planLagret, setPlanLagret] = useState(Boolean(initialPlan));
  const [lagrerPlan, setLagrerPlan] = useState(false);
  const [planFeil, setPlanFeil] = useState<string | null>(null);

  function oppdaterPlanValg(indeks: number, felt: keyof PlanValg, verdi: string | number) {
    setPlanValg((forrige) =>
      forrige.map((v, i) => (i === indeks ? { ...v, [felt]: verdi } : v)),
    );
    setPlanLagret(false);
  }
  function leggTilPlanRad() {
    const ubrukt = fakturerbareProsjekter.find((p) => !planValg.some((v) => v.prosjektId === p.id));
    if (!ubrukt) return;
    setPlanValg((forrige) => [...forrige, { prosjektId: ubrukt.id, timerPerDag: 1 }]);
    setPlanLagret(false);
  }
  function fjernPlanRad(indeks: number) {
    setPlanValg((forrige) => forrige.filter((_, i) => i !== indeks));
    setPlanLagret(false);
  }

  async function lagrePlan() {
    setLagrerPlan(true);
    setPlanFeil(null);
    try {
      const res = await fetch(`/api/consultants/${konsulent.id}/plan`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ valg: planValg }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPlanFeil(data.feil ?? "Kunne ikke lagre planen.");
        return;
      }
      setSnapshot(data.snapshot);
      setHintTekst(data.snapshot.hint);
      setHintKilde("mal");
      setPlanLagret(true);
    } finally {
      setLagrerPlan(false);
    }
  }

  // --- Timeføring ---
  const [nyDato, setNyDato] = useState(asOfDate);
  const [nyType, setNyType] = useState<TimeEntryType>("fakturerbar");
  const [nyProsjekt, setNyProsjekt] = useState(fakturerbareProsjekter[0]?.id ?? "");
  const [nyeTimer, setNyeTimer] = useState(7.5);
  const [lagrerTime, setLagrerTime] = useState(false);
  const [timeFeil, setTimeFeil] = useState<string | null>(null);
  const [timeOk, setTimeOk] = useState(false);

  async function førTime() {
    setLagrerTime(true);
    setTimeFeil(null);
    setTimeOk(false);
    try {
      const res = await fetch(`/api/consultants/${konsulent.id}/timesheet`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          dato: nyDato,
          type: nyType,
          prosjektId: nyType === "fakturerbar" ? nyProsjekt : null,
          timer: nyeTimer,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTimeFeil(data.feil ?? "Kunne ikke føre timen.");
        return;
      }
      setSnapshot(data.snapshot);
      setHintTekst(data.snapshot.hint);
      setHintKilde("mal");
      setHistorikk((forrige) => [data.entry, ...forrige].slice(0, 14));
      setTimeOk(true);
    } finally {
      setLagrerTime(false);
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold">{konsulent.navn}</h1>
        <p className="text-text-secondary">Ditt personlige dashbord</p>
      </header>

      {/* Status og tempo */}
      <section className="rounded-xl border border-surface-border bg-surface-card p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-medium">Faktureringsgrad år-til-dato</h2>
          <StatusBadge severity={snapshot.severity} />
        </div>
        <UtilizationMeter faktureringsgrad={snapshot.faktureringsgradYTD} mål={snapshot.mål} />
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-text-secondary">Fakturerbare timer</dt>
            <dd className="font-medium tabular-nums">{snapshot.fakturerbareTimerYTD.toFixed(1)} t</dd>
          </div>
          <div>
            <dt className="text-text-secondary">Tilgjengelige timer</dt>
            <dd className="font-medium tabular-nums">{snapshot.tilgjengeligeTimerYTD.toFixed(1)} t</dd>
          </div>
          <div>
            <dt className="text-text-secondary">Kommende måned</dt>
            <dd className="font-medium capitalize">{kommendeMåned}</dd>
          </div>
        </dl>
      </section>

      {/* Hint */}
      <section className="rounded-xl border border-surface-border bg-surface-card p-5 shadow-sm">
        <h2 className="mb-2 font-medium">Hint</h2>
        <p className="text-[15px] leading-relaxed">{hintTekst}</p>
        <div className="mt-3 flex items-center gap-2">
          <button
            onClick={friskHint}
            disabled={lasterHint}
            className="rounded-md border border-surface-border px-3 py-1.5 text-sm font-medium transition hover:bg-background disabled:opacity-50"
          >
            {lasterHint ? "Spør …" : "Be AI om et friskere hint"}
          </button>
          {hintKilde === "llm" && (
            <span className="text-xs text-text-secondary">omformulert av språkmodell</span>
          )}
          {hintKilde === "mal" && hintTekst !== snapshot.hint && (
            <span className="text-xs text-text-secondary">
              ingen nøkkel konfigurert — viser regelbasert mal
            </span>
          )}
        </div>
      </section>

      {/* Planlegging: valgknapp-flyt for kommende måned */}
      <section className="rounded-xl border border-surface-border bg-surface-card p-5 shadow-sm">
        <h2 className="mb-1 font-medium capitalize">Planlagt arbeid — {kommendeMåned}</h2>
        <p className="mb-4 text-sm text-text-secondary">
          Velg prosjekt og forventet fakturerbare timer per dag (man–fre). Ingen fritekst.
        </p>
        <div className="space-y-2">
          {planValg.map((v, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              <select
                value={v.prosjektId}
                onChange={(e) => oppdaterPlanValg(i, "prosjektId", e.target.value)}
                className="rounded-md border border-surface-border bg-background px-2 py-1.5 text-sm"
              >
                {fakturerbareProsjekter.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.navn} ({p.kunde})
                  </option>
                ))}
              </select>
              <select
                value={v.timerPerDag}
                onChange={(e) => oppdaterPlanValg(i, "timerPerDag", Number(e.target.value))}
                className="rounded-md border border-surface-border bg-background px-2 py-1.5 text-sm"
              >
                {TIMER_VALG.map((t) => (
                  <option key={t} value={t}>
                    {t} t/dag
                  </option>
                ))}
              </select>
              <button
                onClick={() => fjernPlanRad(i)}
                className="text-sm text-text-secondary hover:text-status-critical"
                aria-label="Fjern rad"
              >
                Fjern
              </button>
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            onClick={leggTilPlanRad}
            disabled={planValg.length >= fakturerbareProsjekter.length}
            className="rounded-md border border-surface-border px-3 py-1.5 text-sm font-medium transition hover:bg-background disabled:opacity-50"
          >
            + Legg til prosjekt
          </button>
          <button
            onClick={lagrePlan}
            disabled={lagrerPlan}
            className="rounded-md px-3 py-1.5 text-sm font-medium text-white transition disabled:opacity-50"
            style={{ backgroundColor: "var(--progress-fill)" }}
          >
            {lagrerPlan ? "Lagrer …" : "Lagre plan"}
          </button>
          {planLagret && <span className="text-sm" style={{ color: "var(--status-good)" }}>Lagret ✓</span>}
          {planFeil && <span className="text-sm" style={{ color: "var(--status-critical)" }}>{planFeil}</span>}
        </div>
      </section>

      {/* Timeføring */}
      <section className="rounded-xl border border-surface-border bg-surface-card p-5 shadow-sm">
        <h2 className="mb-4 font-medium">Før timer</h2>
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col text-sm">
            Dato
            <input
              type="date"
              value={nyDato}
              onChange={(e) => setNyDato(e.target.value)}
              className="mt-1 rounded-md border border-surface-border bg-background px-2 py-1.5 text-sm"
            />
          </label>
          <label className="flex flex-col text-sm">
            Type
            <select
              value={nyType}
              onChange={(e) => setNyType(e.target.value as TimeEntryType)}
              className="mt-1 rounded-md border border-surface-border bg-background px-2 py-1.5 text-sm"
            >
              {Object.entries(TYPE_LABEL).map(([verdi, tekst]) => (
                <option key={verdi} value={verdi}>
                  {tekst}
                </option>
              ))}
            </select>
          </label>
          {nyType === "fakturerbar" && (
            <label className="flex flex-col text-sm">
              Prosjekt
              <select
                value={nyProsjekt}
                onChange={(e) => setNyProsjekt(e.target.value)}
                className="mt-1 rounded-md border border-surface-border bg-background px-2 py-1.5 text-sm"
              >
                {fakturerbareProsjekter.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.navn}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="flex flex-col text-sm">
            Timer
            <select
              value={nyeTimer}
              onChange={(e) => setNyeTimer(Number(e.target.value))}
              className="mt-1 rounded-md border border-surface-border bg-background px-2 py-1.5 text-sm"
            >
              {TIMER_VALG.map((t) => (
                <option key={t} value={t}>
                  {t} t
                </option>
              ))}
            </select>
          </label>
          <button
            onClick={førTime}
            disabled={lagrerTime}
            className="rounded-md px-3 py-1.5 text-sm font-medium text-white transition disabled:opacity-50"
            style={{ backgroundColor: "var(--progress-fill)" }}
          >
            {lagrerTime ? "Fører …" : "Før time"}
          </button>
        </div>
        {timeOk && <p className="mt-2 text-sm" style={{ color: "var(--status-good)" }}>Ført ✓</p>}
        {timeFeil && <p className="mt-2 text-sm" style={{ color: "var(--status-critical)" }}>{timeFeil}</p>}

        <h3 className="mt-6 mb-2 text-sm font-semibold text-text-secondary">Siste føringer</h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] text-sm whitespace-nowrap">
            <thead>
              <tr className="text-left text-text-secondary">
                <th className="py-1 pr-3">Dato</th>
                <th className="py-1 pr-3">Type</th>
                <th className="py-1 pr-3">Prosjekt</th>
                <th className="py-1 pr-3 text-right">Timer</th>
              </tr>
            </thead>
            <tbody>
              {historikk.map((e) => (
                <tr key={e.id} className="border-t border-surface-border">
                  <td className="py-1.5 pr-3 tabular-nums">{e.dato}</td>
                  <td className="py-1.5 pr-3">{TYPE_LABEL[e.type]}</td>
                  <td className="py-1.5 pr-3">{prosjektNavn(e.prosjektId)}</td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">{e.timer}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
