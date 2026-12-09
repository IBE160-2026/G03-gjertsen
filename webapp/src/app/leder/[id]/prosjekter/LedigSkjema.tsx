"use client";

// Skjema for å merke et prosjekt som ledig, oppdatere det eller lukke det (PRD FR-16).

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Project } from "@/lib/types";

export function LedigSkjema({ prosjektId, åpen }: { prosjektId: string; åpen: Project["åpen"] }) {
  const router = useRouter();
  const [timer, setTimer] = useState(String(åpen?.timerPerUke ?? 15));
  const [notat, setNotat] = useState(åpen?.notat ?? "");
  const [feil, setFeil] = useState<string | null>(null);
  const [jobber, setJobber] = useState(false);

  async function kall(method: "PUT" | "DELETE") {
    setJobber(true);
    setFeil(null);
    const res = await fetch(`/api/prosjekter/${prosjektId}/apen`, {
      method,
      headers: { "content-type": "application/json" },
      body: method === "PUT" ? JSON.stringify({ timerPerUke: Number(timer.replace(",", ".")), notat }) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    setJobber(false);
    if (!res.ok) return setFeil(data.feil ?? "Noe gikk galt.");
    router.refresh();
  }

  const felt = "felt";
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        kall("PUT");
      }}
    >
      <label className="flex flex-col text-sm">
        Timer per uke
        <input inputMode="decimal" value={timer} onChange={(e) => setTimer(e.target.value)} className={`${felt} mt-1 w-24`} />
      </label>
      <label className="flex min-w-48 flex-1 flex-col text-sm">
        Notat (valgfritt)
        <input value={notat} onChange={(e) => setNotat(e.target.value)} placeholder="Hva trengs?" className={`${felt} mt-1`} />
      </label>
      <button disabled={jobber} className="knapp knapp-primær">
        {åpen ? "Oppdater" : "Merk som ledig"}
      </button>
      {åpen && (
        <button type="button" disabled={jobber} onClick={() => kall("DELETE")} className="knapp knapp-sekundær">
          Lukk
        </button>
      )}
      {feil && (
        <p role="alert" className="w-full text-sm" style={{ color: "var(--status-critical)" }}>
          {feil}
        </p>
      )}
    </form>
  );
}
