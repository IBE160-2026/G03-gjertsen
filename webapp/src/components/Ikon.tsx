// Enkle strekikoner (24×24, 1,75 px strek) til menyen og nøkkeltallene.
// Tegnet inline, så appen ikke trenger et ikonbibliotek.

const STIER = {
  oversikt: "M3 12l9-8 9 8M5 10v10h5v-6h4v6h5V10",
  planlegg: "M7 3v4M17 3v4M3 9h18M5 5h14a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2zM8 13h3v3H8z",
  timer: "M12 7v5l3 2M21 12a9 9 0 11-18 0 9 9 0 0118 0z",
  innsikt: "M3 3v18h18M7 15l4-4 3 3 6-6",
  prosjekter: "M4 7h16v12a1 1 0 01-1 1H5a1 1 0 01-1-1V7zM9 7V5a1 1 0 011-1h4a1 1 0 011 1v2M4 12h16",
  meldinger: "M4 5h16a1 1 0 011 1v10a1 1 0 01-1 1H9l-5 4v-4H4a1 1 0 01-1-1V6a1 1 0 011-1z",
  team: "M16 19v-1a4 4 0 00-4-4H6a4 4 0 00-4 4v1M9 10a3 3 0 100-6 3 3 0 000 6zM22 19v-1a4 4 0 00-3-3.87M16 4.13A3 3 0 0116 10",
  kapasitet: "M3 4h18v16H3zM3 9h18M3 14h18M9 4v16M15 4v16",
  logo: "M12 2l8.5 5v10L12 22l-8.5-5V7L12 2zM12 8v8M8.5 10l3.5 2 3.5-2",
  ki: "M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3zM19 16v4M17 18h4",
  ut: "M15 4h3a2 2 0 012 2v12a2 2 0 01-2 2h-3M10 16l-4-4 4-4M6 12h10",
  pil: "M5 12h14M13 6l6 6-6 6",
  sjekk: "M5 12l4 4 10-10",
  advarsel: "M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z",
} as const;

export type IkonNavn = keyof typeof STIER;

export function Ikon({ navn, className = "h-5 w-5" }: { navn: IkonNavn; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={STIER[navn]} />
    </svg>
  );
}

/** Seks prikker: det vanlige tegnet på at noe kan dras. */
export function Håndtak({ className = "h-4 w-3" }: { className?: string }) {
  return (
    <svg viewBox="0 0 12 16" fill="currentColor" className={`shrink-0 ${className}`} aria-hidden="true">
      {[3, 8, 13].flatMap((y) => [3.5, 8.5].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r={1.4} />))}
    </svg>
  );
}

/** Rund avatar med initialer. */
export function Avatar({ navn, størrelse = "h-9 w-9 text-sm" }: { navn: string; størrelse?: string }) {
  const initialer = navn
    .split(" ")
    .map((d) => d[0])
    .slice(0, 2)
    .join("");
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-full bg-brand-soft font-semibold text-brand-tekst ${størrelse}`} aria-hidden="true">
      {initialer}
    </span>
  );
}
