"use client";

// Skjema for å opprette et nytt prosjekt (PRD FR-25). Brukes i planleggeren
// og dagsrammen; det nye prosjektet kan tas i bruk med en gang.

import { useState } from "react";
import type { Portfolio, Project } from "@/lib/types";

export function NyttProsjektSkjema({
  porteføljer,
  opprettet,
  avbryt,
}: {
  porteføljer: Portfolio[];
  opprettet: (p: Project) => void;
  avbryt: () => void;
}) {
  const [navn, setNavn] = useState("");
  const [kunde, setKunde] = useState("");
  const [fakturerbar, setFakturerbar] = useState(true);
  const [portefølje, setPortefølje] = useState("");
  const [feil, setFeil] = useState<string | null>(null);
  const [lagrer, setLagrer] = useState(false);

  async function lagre(e: React.FormEvent) {
    e.preventDefault();
    setLagrer(true);
    setFeil(null);
    try {
      const res = await fetch("/api/prosjekter", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ navn, kunde, fakturerbar, portefoljeId: portefølje || null }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setFeil(data.feil ?? "Kunne ikke opprette prosjektet.");
      opprettet(data.prosjekt as Project);
    } finally {
      setLagrer(false);
    }
  }

  return (
    <form onSubmit={lagre} className="kort mt-3 grid gap-3 p-4 sm:grid-cols-2" aria-label="Nytt prosjekt">
      <div className="sm:col-span-2">
        <h3 className="font-semibold">Nytt prosjekt</h3>
        <p className="text-sm text-text-secondary">Prosjektet blir tilgjengelig for alle med en gang, og havner i prosjektlista di når du planlegger på det.</p>
      </div>
      <label className="flex flex-col gap-1 text-sm">
        Navn
        <input className="felt" value={navn} onChange={(e) => setNavn(e.target.value)} placeholder="F.eks. Ny nettbutikk" required autoFocus />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Kunde {fakturerbar ? "" : <span className="text-text-secondary">(valgfritt)</span>}
        <input className="felt" value={kunde} onChange={(e) => setKunde(e.target.value)} placeholder="F.eks. Molde Handel AS" />
      </label>
      <fieldset className="flex flex-col gap-1 text-sm">
        <legend className="mb-1">Type</legend>
        <div className="flex gap-2">
          {[
            { verdi: true, tekst: "Fakturerbart" },
            { verdi: false, tekst: "Internt" },
          ].map((v) => (
            <label key={v.tekst} className={`knapp flex-1 cursor-pointer ${fakturerbar === v.verdi ? "bg-brand-soft text-brand-tekst ring-1 ring-brand" : "knapp-sekundær"}`}>
              <input type="radio" name="type" className="sr-only" checked={fakturerbar === v.verdi} onChange={() => setFakturerbar(v.verdi)} />
              {v.tekst}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="flex flex-col gap-1 text-sm">
        Portefølje
        <select className="felt" value={portefølje} onChange={(e) => setPortefølje(e.target.value)} disabled={!fakturerbar}>
          <option value="">Ingen portefølje</option>
          {porteføljer.map((p) => (
            <option key={p.id} value={p.id}>
              {p.navn}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
        <button className="knapp knapp-primær" disabled={lagrer}>
          {lagrer ? "Oppretter …" : "Opprett prosjekt"}
        </button>
        <button type="button" className="knapp knapp-sekundær" onClick={avbryt}>
          Avbryt
        </button>
        {feil && (
          <span role="alert" className="text-sm" style={{ color: "var(--status-critical)" }}>
            {feil}
          </span>
        )}
      </div>
    </form>
  );
}
