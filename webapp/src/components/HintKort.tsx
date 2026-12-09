"use client";

// Det regelbaserte hintet, med valgfri omformulering av en språkmodell
// (brief.md, "AI-rolle (presisert)"): tallene kommer alltid fra reglene.

import { useState } from "react";

export function HintKort({ hint }: { hint: string }) {
  const [tekst, setTekst] = useState(hint);
  const [kilde, setKilde] = useState<"mal" | "llm">("mal");
  const [laster, setLaster] = useState(false);

  async function friskHint() {
    setLaster(true);
    try {
      const res = await fetch("/api/hint/rephrase", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tekst: hint }),
      });
      const data = await res.json();
      setTekst(data.tekst ?? hint);
      setKilde(data.kilde ?? "mal");
    } finally {
      setLaster(false);
    }
  }

  return (
    <div>
      <p className="text-[15px] leading-relaxed">{tekst}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          onClick={friskHint}
          disabled={laster}
          className="knapp knapp-sekundær"
        >
          {laster ? "Spør …" : "Be AI om et friskere hint"}
        </button>
        {kilde === "llm" && <span className="text-xs text-text-secondary">omformulert av språkmodell</span>}
        {kilde === "mal" && tekst === hint && laster === false && (
          <span className="text-xs text-text-secondary">regelbasert</span>
        )}
      </div>
    </div>
  );
}
