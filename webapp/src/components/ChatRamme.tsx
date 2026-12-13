"use client";

// KI-chatten nede til høyre på alle konsulentens sider (PRD FR-27). Den ligger
// i layouten, så samtalen beholdes når man går fra oversikten til planleggeren.
// På brede skjermer legger panelet seg ved siden av innholdet, ikke oppå.

import { useEffect, useRef, useState } from "react";
import { ÅPNE_CHAT, HintSamtale } from "./HintSamtale";
import { Ikon } from "./Ikon";

/** Samme bredde som `xl:` i klassene under. */
const BRED_SKJERM = "(min-width: 1280px)";

export function ChatRamme({ konsulentId, children }: { konsulentId: string; children: React.ReactNode }) {
  const [åpen, setÅpen] = useState(false);
  const knapp = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);

  useEffect(() => {
    const åpne = () => setÅpen(true);
    window.addEventListener(ÅPNE_CHAT, åpne);
    return () => window.removeEventListener(ÅPNE_CHAT, åpne);
  }, []);

  useEffect(() => {
    if (åpen) panel.current?.querySelector("input")?.focus();
  }, [åpen]);

  function lukk() {
    setÅpen(false);
    // Knappen er skjult til neste tegning, så fokus settes etterpå.
    requestAnimationFrame(() => knapp.current?.focus());
  }

  return (
    <>
      <div className={`min-h-full ${åpen ? "xl:pr-96" : ""}`}>{children}</div>

      <button
        ref={knapp}
        type="button"
        hidden={åpen}
        onClick={() => setÅpen(true)}
        className={`fixed bottom-20 right-4 z-30 items-center gap-2 rounded-full bg-brand px-4 py-3 text-sm font-semibold text-white shadow-lg transition hover:brightness-110 lg:bottom-6 lg:right-6 ${åpen ? "hidden" : "inline-flex"}`}
      >
        <Ikon navn="ki" /> Spør AI
      </button>

      <aside
        ref={panel}
        hidden={!åpen}
        aria-label="AI-chat"
        onKeyDown={(e) => e.key === "Escape" && lukk()}
        className={`fixed inset-0 z-40 flex-col bg-surface-card sm:left-auto sm:w-96 sm:border-l sm:border-surface-border sm:shadow-xl xl:shadow-none ${åpen ? "flex" : "hidden"}`}
      >
        <div className="flex items-center gap-3 border-b border-surface-border px-4 py-3">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-white">
            <Ikon navn="ki" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold tracking-tight">Spør AI</h2>
            <p className="text-xs text-text-secondary">Om hintet ditt og planen for uka</p>
          </div>
          <button type="button" onClick={lukk} aria-label="Lukk AI-chatten" className="rounded-lg px-2.5 py-1.5 text-text-secondary hover:bg-surface-sunken hover:text-foreground">
            ✕
          </button>
        </div>
        <HintSamtale
          konsulentId={konsulentId}
          påNaviger={() => {
            // På smale skjermer dekker panelet siden man nettopp gikk til.
            if (!window.matchMedia(BRED_SKJERM).matches) setÅpen(false);
          }}
        />
      </aside>
    </>
  );
}
