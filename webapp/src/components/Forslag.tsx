"use client";

// Handlingsrettede forslag (PRD FR-26): hvert forslag har en knapp som gjør
// noe — planlegge, se et ledig prosjekt, eller si fra til nærmeste leder
// med en ferdigskrevet melding som kan redigeres før den sendes.

import { useState } from "react";
import Link from "next/link";
import type { Forslag as ForslagT, Handling } from "@/lib/handlinger";
import { Ikon, type IkonNavn } from "./Ikon";

const IKON: Record<ForslagT["id"], IkonNavn> = {
  ledig: "planlegg",
  "ledig-prosjekt": "prosjekter",
  fungerte: "innsikt",
  etterslep: "advarsel",
};

export function Forslag({ forslag }: { forslag: ForslagT[] }) {
  if (forslag.length === 0) {
    return (
      <p className="flex items-center gap-2 text-sm text-text-secondary">
        <Ikon navn="sjekk" className="h-4 w-4" /> Ingenting å gjøre akkurat nå — du ligger godt an og har planlagt de neste ukene.
      </p>
    );
  }
  return (
    <ul className="space-y-4">
      {forslag.map((f) => (
        <li key={f.id} className="flex gap-3">
          <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand-tekst">
            <Ikon navn={IKON[f.id]} className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="font-semibold">{f.tittel}</div>
            <p className="mt-0.5 text-sm text-text-secondary">{f.tekst}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {f.handlinger.map((h) => (
                <HandlingKnapp key={h.etikett} handling={h} />
              ))}
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

function HandlingKnapp({ handling }: { handling: Handling }) {
  const [åpen, setÅpen] = useState(false);
  const [tekst, setTekst] = useState(handling.type === "melding" ? handling.utkast : "");
  const [status, setStatus] = useState<"klar" | "sender" | "sendt" | string>("klar");

  if (handling.type === "lenke") {
    return (
      <Link href={handling.href} className="knapp knapp-sekundær py-1.5">
        {handling.etikett} <Ikon navn="pil" className="h-4 w-4" />
      </Link>
    );
  }
  if (status === "sendt") {
    return (
      <span className="inline-flex items-center gap-1 text-sm font-medium" style={{ color: "var(--status-good)" }}>
        <Ikon navn="sjekk" className="h-4 w-4" /> Sendt til {handling.tilNavn}
      </span>
    );
  }
  if (!åpen) {
    return (
      <button onClick={() => setÅpen(true)} className="knapp knapp-primær py-1.5">
        <Ikon navn="meldinger" className="h-4 w-4" /> {handling.etikett}
      </button>
    );
  }
  return (
    <form
      className="w-full space-y-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setStatus("sender");
        const res = await fetch("/api/meldinger", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ tilId: handling.tilId, tekst }),
        });
        const data = await res.json().catch(() => ({}));
        setStatus(res.ok ? "sendt" : (data.feil ?? "Kunne ikke sende."));
      }}
    >
      <label htmlFor={`utkast-${handling.tilId}`} className="text-sm">
        Melding til {handling.tilNavn}
      </label>
      <textarea id={`utkast-${handling.tilId}`} className="felt w-full" rows={3} value={tekst} onChange={(e) => setTekst(e.target.value)} />
      <div className="flex flex-wrap items-center gap-2">
        <button className="knapp knapp-primær py-1.5" disabled={status === "sender" || !tekst.trim()}>
          {status === "sender" ? "Sender …" : "Send"}
        </button>
        <button type="button" className="knapp knapp-sekundær py-1.5" onClick={() => setÅpen(false)}>
          Avbryt
        </button>
        {status !== "klar" && status !== "sender" && (
          <span role="alert" className="text-sm" style={{ color: "var(--status-critical)" }}>
            {status}
          </span>
        )}
      </div>
    </form>
  );
}
