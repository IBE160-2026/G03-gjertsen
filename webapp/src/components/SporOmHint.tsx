"use client";

// Inviterer til å prate om hintet: knappene åpner KI-chatten med spørsmålet.
import { åpneChat, STARTSPØRSMÅL } from "./HintSamtale";
import { Ikon } from "./Ikon";

export function SpørOmHint() {
  return (
    <div className="mt-4 border-t border-surface-border pt-4">
      <p className="text-sm text-text-secondary">Lurer du på noe, eller vil du ha hjelp til å fylle uka?</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {STARTSPØRSMÅL.map((s, i) => (
          <button key={s} type="button" onClick={() => åpneChat(s)} className={`knapp py-1.5 text-left text-xs ${i === 0 ? "knapp-primær" : "knapp-sekundær"}`}>
            {i === 0 && <Ikon navn="ki" className="h-4 w-4" />}
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}
