// Felles klient til språkmodellen, med tak på antall kall. Appen har ingen
// passord, så på den offentlige siden kan hvem som helst bruke AI-en. Taket
// begrenser kostnaden; når det er nådd, brukes de regelbaserte svarene.
import Anthropic from "@anthropic-ai/sdk";

const MAKS_PER_MINUTT = 15;
const STANDARD_PER_DAG = 300;

export interface Forbruk {
  dag: string;
  iDag: number;
  sisteMinutt: number[];
}

/** Teller kallet og svarer true, eller false når taket per minutt eller dag er nådd. */
export function tellKall(f: Forbruk, nå: number, maksPerDag: number): boolean {
  const dag = new Date(nå).toISOString().slice(0, 10);
  if (f.dag !== dag) {
    f.dag = dag;
    f.iDag = 0;
  }
  f.sisteMinutt = f.sisteMinutt.filter((t) => nå - t < 60_000);
  if (f.iDag >= maksPerDag || f.sisteMinutt.length >= MAKS_PER_MINUTT) return false;
  f.iDag++;
  f.sisteMinutt.push(nå);
  return true;
}

// På globalThis, fordi hver API-rute kan få sin egen kopi av modulen.
const delt = globalThis as typeof globalThis & { __aiForbruk?: Forbruk };

/** Klienten, eller undefined uten nøkkel eller når taket er nådd. */
export function hentAiKlient(valg: { timeout: number; maxRetries: number }): Anthropic | undefined {
  if (!process.env.ANTHROPIC_API_KEY) return undefined;
  const ønsket = Number(process.env.AI_MAKS_PER_DAG || STANDARD_PER_DAG);
  delt.__aiForbruk ??= { dag: "", iDag: 0, sisteMinutt: [] };
  return tellKall(delt.__aiForbruk, Date.now(), Number.isFinite(ønsket) ? ønsket : STANDARD_PER_DAG) ? new Anthropic(valg) : undefined;
}
