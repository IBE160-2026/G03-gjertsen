"use client";

// Synk fra koblede integrasjoner (PRD FR-21, FR-22) og ny sending av
// føringer som ikke kom fram til Tripletex (FR-23).

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { TimeKilde } from "@/lib/types";

export function Integrasjoner({
  konsulentId,
  integrasjoner,
  ikkeSendt,
}: {
  konsulentId: string;
  integrasjoner: { kilde: TimeKilde; navn: string }[];
  ikkeSendt: number;
}) {
  const router = useRouter();
  const [jobber, setJobber] = useState<string | null>(null);
  const [melding, setMelding] = useState<{ ok: boolean; tekst: string } | null>(null);

  async function kjør(nøkkel: string, url: string, tekst: (data: Record<string, never>) => string) {
    setJobber(nøkkel);
    setMelding(null);
    try {
      const res = await fetch(url, { method: "POST" });
      const data = await res.json();
      setMelding(res.ok ? { ok: true, tekst: tekst(data) } : { ok: false, tekst: data.feil ?? "Noe gikk galt." });
      if (res.ok) router.refresh();
    } catch {
      setMelding({ ok: false, tekst: "Fikk ikke kontakt med serveren." });
    } finally {
      setJobber(null);
    }
  }

  if (integrasjoner.length === 0) {
    return (
      <p className="text-xs text-text-secondary">
        Ingen integrasjon er koblet til deg. Clockify og Tripletex kobles til med nøkler i <code>.env.local</code> — se README, «API-nøkler».
      </p>
    );
  }

  return (
    <section className="kort p-4 text-sm shadow-sm">
      <h2 className="mb-2 font-medium">Integrasjoner</h2>
      <div className="flex flex-wrap items-center gap-2">
        {integrasjoner.map((i) => (
          <button
            key={i.kilde}
            disabled={jobber !== null}
            onClick={() =>
              kjør(i.kilde, `/api/consultants/${konsulentId}/sync/${i.kilde}`, (d) => {
                const r = (d as unknown as { resultat: { hentet: number; nye: number; oppdaterte: number; slettede: number; fra: string; til: string } }).resultat;
                return `${i.navn}: hentet ${r.hentet} føringer (${r.fra} – ${r.til}) — ${r.nye} nye, ${r.oppdaterte} oppdatert, ${r.slettede} fjernet.`;
              })
            }
            className="knapp knapp-sekundær"
          >
            {jobber === i.kilde ? "Henter …" : `Hent timer fra ${i.navn}`}
          </button>
        ))}
        {ikkeSendt > 0 && integrasjoner.some((i) => i.kilde === "tripletex") && (
          <button
            disabled={jobber !== null}
            onClick={() =>
              kjør("send", `/api/consultants/${konsulentId}/tripletex/send`, (d) => {
                const r = (d as unknown as { resultat: { sendt: number; ikkeSendt: unknown[] } }).resultat;
                return `Sendt ${r.sendt}, fortsatt ikke sendt: ${r.ikkeSendt.length}.`;
              })
            }
            className="knapp text-white"
            style={{ background: "var(--status-critical)" }}
          >
            Send {ikkeSendt} føring(er) til Tripletex på nytt
          </button>
        )}
      </div>
      {melding && (
        <p role="status" className="mt-2" style={{ color: melding.ok ? "var(--status-good)" : "var(--status-critical)" }}>
          {melding.tekst}
        </p>
      )}
    </section>
  );
}
