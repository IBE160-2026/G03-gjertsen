"use client";

// Måler bredden på et element, slik at SVG-diagrammene kan tegnes i ekte
// piksler. Med en fast viewBox ville tekst og streker krympe på mobil.

import { useEffect, useRef, useState } from "react";

export function useBredde<T extends HTMLElement>(standard = 640) {
  const ref = useRef<T | null>(null);
  const [bredde, setBredde] = useState(standard);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new ResizeObserver(([e]) => setBredde(Math.max(280, Math.round(e.contentRect.width))));
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  return [ref, bredde] as const;
}
