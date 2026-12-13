// Kalenderhjelpere: virkedager, norske helligdager og tilgjengelige timer.
// Se brief.md -> "Beregningsregler" -> "Tilgjengelige timer per periode".

export const STANDARD_ARBEIDSDAG_TIMER = 7.5;

/** Dato uten tidssone-forviklinger: alltid lokal midnatt, kun år/måned/dag. */
function lagDato(year: number, monthIndex0: number, day: number): Date {
  return new Date(year, monthIndex0, day);
}

/** Lokal dato som YYYY-MM-DD. Bruk denne, ikke toISOString(), som gir UTC-datoen. */
export function tilISODato(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** true for en ekte kalenderdato på formen YYYY-MM-DD (avviser f.eks. 2026-02-31). */
export function erGyldigISODato(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const [year, month, day] = iso.split("-").map(Number);
  return tilISODato(lagDato(year, month - 1, day)) === iso;
}

/** ISO-dato flyttet `dager` dager fram (eller tilbake ved negativt tall). */
export function leggTilDagerISO(iso: string, dager: number): string {
  const [year, month, day] = iso.split("-").map(Number);
  return tilISODato(lagDato(year, month - 1, day + dager));
}

/**
 * Beregner 1. påskedag (Easter Sunday) for et gitt år med
 * Anonymous Gregorian/Meeus-Jones-Butcher-algoritmen. Virker for alle år
 * i den gregorianske kalenderen, ikke bare 2026 — unngår å hardkode en
 * dato vi ikke kan verifisere fra hukommelsen.
 */
export function beregnFørstePåskedag(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31); // 3 = mars, 4 = april
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return lagDato(year, month - 1, day);
}

function leggTilDager(d: Date, dager: number): Date {
  const kopi = new Date(d);
  kopi.setDate(kopi.getDate() + dager);
  return kopi;
}

export interface Merkedag {
  navn: string;
  /**
   * true for røde dager. Julaften og nyttårsaften er ikke røde, så de teller
   * som arbeidstid i beregningene — men mange har fri, så forslag unngår dem.
   */
  rød: boolean;
}

/** Norske røde dager (bevegelige + fastsatte), julaften og nyttårsaften for et gitt år. */
export function norskeMerkedager(year: number): Map<string, Merkedag> {
  const påske = beregnFørstePåskedag(year);
  const røde: [Date, string][] = [
    [lagDato(year, 0, 1), "1. nyttårsdag"],
    [leggTilDager(påske, -3), "Skjærtorsdag"],
    [leggTilDager(påske, -2), "Langfredag"],
    [påske, "1. påskedag"],
    [leggTilDager(påske, 1), "2. påskedag"],
    [lagDato(year, 4, 1), "1. mai"],
    [leggTilDager(påske, 39), "Kristi himmelfartsdag"],
    [lagDato(year, 4, 17), "17. mai"],
    [leggTilDager(påske, 49), "1. pinsedag"],
    [leggTilDager(påske, 50), "2. pinsedag"],
    [lagDato(year, 11, 25), "1. juledag"],
    [lagDato(year, 11, 26), "2. juledag"],
  ];
  return new Map<string, Merkedag>([
    ...røde.map(([d, navn]) => [tilISODato(d), { navn, rød: true }] as const),
    [`${year}-12-24`, { navn: "Julaften", rød: false }],
    [`${year}-12-31`, { navn: "Nyttårsaften", rød: false }],
  ]);
}

const merkedagCache = new Map<number, Map<string, Merkedag>>();
/** Rød dag, julaften eller nyttårsaften på datoen, ellers undefined. */
export function merkedag(iso: string): Merkedag | undefined {
  const år = Number(iso.slice(0, 4));
  if (!merkedagCache.has(år)) merkedagCache.set(år, norskeMerkedager(år));
  return merkedagCache.get(år)!.get(iso);
}

/** De røde dagene i et år, som et sett av ISO-datoer. De gir ingen arbeidstid. */
export function norskeHelligdager(year: number): Set<string> {
  return new Set([...norskeMerkedager(year)].filter(([, m]) => m.rød).map(([dato]) => dato));
}

/** true for mandag–fredag. */
export function erVirkedag(dato: Date): boolean {
  const ukedag = dato.getDay(); // 0 = søndag, 6 = lørdag
  return ukedag >= 1 && ukedag <= 5;
}

export interface TellPeriodeResultat {
  virkedager: number;
  helligdagerPåVirkedag: number;
}

/**
 * Teller virkedager og helligdager-på-virkedag i det halvåpne intervallet
 * [fraISO, tilISODatoEksklusiv). Brukes som grunnlag for tilgjengelige timer.
 */
export function tellVirkedagerOgHelligdager(
  fraISO: string,
  tilISODatoEksklusiv: string,
): TellPeriodeResultat {
  const fra = new Date(fraISO + "T00:00:00");
  const til = new Date(tilISODatoEksklusiv + "T00:00:00");
  let virkedager = 0;
  let helligdagerPåVirkedag = 0;
  const helligdagerPerÅr = new Map<number, Set<string>>();

  for (let d = new Date(fra); d < til; d = leggTilDager(d, 1)) {
    if (!erVirkedag(d)) continue;
    virkedager++;
    const year = d.getFullYear();
    if (!helligdagerPerÅr.has(year)) {
      helligdagerPerÅr.set(year, norskeHelligdager(year));
    }
    if (helligdagerPerÅr.get(year)!.has(tilISODato(d))) {
      helligdagerPåVirkedag++;
    }
  }
  return { virkedager, helligdagerPåVirkedag };
}

/**
 * Tilgjengelige timer for perioden [fraISO, tilISODatoEksklusiv), etter
 * formelen i Beregningsregler: 7,5t × virkedager, minus helligdager på
 * virkedag, minus registrerte fraværstimer (ferie/sykdom) i perioden.
 */
export function tilgjengeligeTimerForPeriode(
  fraISO: string,
  tilISODatoEksklusiv: string,
  fraværstimerIPerioden: number = 0,
): number {
  const { virkedager, helligdagerPåVirkedag } = tellVirkedagerOgHelligdager(
    fraISO,
    tilISODatoEksklusiv,
  );
  const bruttoTimer =
    STANDARD_ARBEIDSDAG_TIMER * (virkedager - helligdagerPåVirkedag);
  return Math.max(0, bruttoTimer - fraværstimerIPerioden);
}

/** Første dag i måneden etter `måned` (YYYY-MM), som ISO-dato — brukes som eksklusiv øvre grense. */
export function førsteDagINesteMåned(måned: string): string {
  const [year, month] = måned.split("-").map(Number);
  const d = lagDato(year, month, 1); // month er 1-indeksert input -> month gir neste måned i 0-indeksert Date
  return tilISODato(d);
}

/** Første dag i gitt måned (YYYY-MM), som ISO-dato. */
export function førsteDagIMåned(måned: string): string {
  const [year, month] = måned.split("-").map(Number);
  return tilISODato(lagDato(year, month - 1, 1));
}

/** Antall virkedager i en gitt måned (YYYY-MM), uavhengig av helligdager. */
export function virkedagerIMåned(måned: string): number {
  return tellVirkedagerOgHelligdager(
    førsteDagIMåned(måned),
    førsteDagINesteMåned(måned),
  ).virkedager;
}
