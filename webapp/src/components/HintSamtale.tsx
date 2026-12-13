"use client";

// «Snakk om uka di» (PRD FR-27): konsulenten kan spørre om hintet og få hjelp
// til å strukturere uka. Planforslag lagres først når de godkjennes her.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { tall, timer } from "@/lib/format";
import { Ikon } from "./Ikon";

interface Plan {
  linjer: { dato: string; prosjektId: string; timer: number; prosjekt: string; ukedag: string; ukenr: number }[];
  mandag: string;
  /** Satt når planen erstatter det som alt ligger i uka. */
  erstatter: { ukenr: number; versjon: string; timer: number } | null;
  lagret?: boolean;
  justert: boolean;
  /** Det høyeste som er mulig i år, når årsmålet ikke kan nås. */
  maks: number | null;
  prognoseFør: number;
  prognoseEtter: number;
}

interface Innlegg {
  rolle: "bruker" | "assistent";
  tekst: string;
  plan?: Plan | null;
  prosjekter?: { id: string; navn: string; timerPerUke: number; notat?: string }[];
  kilde?: "llm" | "regler";
  aiFeilet?: boolean;
  ukjenteTall?: boolean;
}

export const STARTSPØRSMÅL = ["Hjelp meg å strukturere uka", "Hva er mulig å oppnå framover?", "Hvilke prosjekter er ledige?", "Hvorfor får jeg dette hintet?"];

export const ÅPNE_CHAT = "åpne-chat";

/** Åpner chatten fra hvor som helst på siden, og stiller spørsmålet. */
export function åpneChat(spørsmål: string) {
  window.dispatchEvent(new CustomEvent(ÅPNE_CHAT, { detail: spørsmål }));
}

export function HintSamtale({ konsulentId, påNaviger }: { konsulentId: string; påNaviger: () => void }) {
  const [innlegg, setInnlegg] = useState<Innlegg[]>([]);
  const [valg, setValg] = useState(STARTSPØRSMÅL);
  const [tekst, setTekst] = useState("");
  const [venter, setVenter] = useState(false);
  const [feil, setFeil] = useState("");
  const logg = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Vis det nyeste innlegget fra starten, så et langt svar kan leses ovenfra.
    const siste = logg.current?.lastElementChild as HTMLElement | null | undefined;
    if (siste) logg.current?.scrollTo({ top: siste.offsetTop });
  }, [innlegg, venter]);

  // Uten avhengigheter: lytteren skal alltid bruke den nyeste samtalen.
  useEffect(() => {
    const spør = (e: Event) => send((e as CustomEvent<string>).detail);
    window.addEventListener(ÅPNE_CHAT, spør);
    return () => window.removeEventListener(ÅPNE_CHAT, spør);
  });

  async function send(melding: string) {
    const ren = melding.trim();
    if (!ren || venter) return;
    const samtale: Innlegg[] = [...innlegg, { rolle: "bruker", tekst: ren }];
    setInnlegg(samtale);
    setTekst("");
    setFeil("");
    setVenter(true);
    try {
      const res = await fetch(`/api/consultants/${konsulentId}/assistent`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ meldinger: samtale.map((m) => ({
            rolle: m.rolle,
            tekst: m.tekst,
            plan: m.plan && { linjer: m.plan.linjer, erstatterUke: m.plan.erstatter?.ukenr, lagret: m.plan.lagret },
          })) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.feil);
      setInnlegg([...samtale, { rolle: "assistent", tekst: data.svar, plan: data.plan, prosjekter: data.prosjekter, kilde: data.kilde, aiFeilet: data.aiFeilet, ukjenteTall: data.ukjenteTall }]);
      setValg(data.oppfølging ?? []);
    } catch (e) {
      // Legg meldingen tilbake i feltet, så den kan sendes på nytt.
      setInnlegg(innlegg);
      setTekst(ren);
      setFeil((e instanceof Error && e.message) || "Fikk ikke svar. Prøv igjen.");
    } finally {
      setVenter(false);
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col p-4">
      {innlegg.length === 0 ? (
        <p className="flex-1 text-sm leading-relaxed text-text-secondary">
          Hei! Jeg kan forklare hintet ditt og foreslå en plan for uka. Ingenting legges inn i planen før du godkjenner det.
          Meldingene kan bli sendt til Claude fra Anthropic, så ikke skriv personopplysninger.
        </p>
      ) : (
        <div ref={logg} role="log" aria-label="Samtale om uka" tabIndex={0} className="relative min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
          {innlegg.map((m, i) => (
            <div key={i} className={m.rolle === "bruker" ? "flex justify-end" : ""}>
              <div
                className={`relative rounded-xl px-3 py-2 text-sm leading-relaxed ${
                  m.rolle === "bruker" ? "max-w-[85%] bg-brand-soft text-brand-tekst" : "bg-surface-sunken"
                }`}
              >
                <span className="sr-only">{m.rolle === "bruker" ? "Du: " : "Assistenten: "}</span>
                <p className="whitespace-pre-line">{m.tekst}</p>
                {m.plan && (
                  <Planforslag
                    konsulentId={konsulentId}
                    plan={m.plan}
                    aktiv={i === innlegg.length - 1 && !venter}
                    påNaviger={påNaviger}
                    påLagret={() => setInnlegg((alle) => alle.map((x, n) => (n === i && x.plan ? { ...x, plan: { ...x.plan, lagret: true } } : x)))}
                  />
                )}
                {m.prosjekter && m.prosjekter.length > 0 && (
                  <div className="mt-2 rounded-lg border border-surface-border bg-surface-card p-3">
                    <div className="font-semibold">Ledige prosjekter</div>
                    <ul className="mt-1.5 space-y-2">
                      {m.prosjekter.map((p) => (
                        <li key={p.id}>
                          <div className="flex justify-between gap-3">
                            <span className="font-medium">{p.navn}</span>
                            <span className="shrink-0 tabular-nums">{timer(p.timerPerUke)} t/uke</span>
                          </div>
                          {p.notat && <p className="text-xs text-text-secondary">{p.notat}</p>}
                        </li>
                      ))}
                    </ul>
                    <Link href={`/konsulent/${konsulentId}/prosjekter`} onClick={påNaviger} className="knapp knapp-sekundær mt-3 py-1.5">
                      Be om å bli med
                    </Link>
                  </div>
                )}
                {m.rolle === "assistent" && (
                  <p className="mt-1.5 text-xs text-text-secondary">
                    {m.kilde === "llm" ? "Skrevet av KI, som kan ta feil." : m.aiFeilet ? "AI er ikke tilgjengelig akkurat nå, så dette er et regelbasert svar." : "Regelbasert svar."}
                    {m.ukjenteTall && " Svaret har tall appen ikke har kontrollert."}
                  </p>
                )}
              </div>
            </div>
          ))}
          {venter && <p className="text-sm text-text-secondary">Tenker …</p>}
        </div>
      )}

      {!venter && valg.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {valg.map((v) => (
            <button key={v} type="button" onClick={() => send(v)} className="knapp knapp-sekundær py-1.5 text-left text-xs">
              {v}
            </button>
          ))}
        </div>
      )}

      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          send(tekst);
        }}
      >
        <input
          aria-label="Skriv til assistenten"
          className="felt min-w-0 flex-1"
          placeholder="F.eks. «2 timer hver dag»"
          maxLength={600}
          value={tekst}
          onChange={(e) => setTekst(e.target.value)}
        />
        <button className="knapp knapp-primær" disabled={venter || !tekst.trim()}>
          Spør
        </button>
      </form>
      {feil && (
        <p role="alert" className="mt-2 text-sm" style={{ color: "var(--status-critical)" }}>
          {feil}
        </p>
      )}
    </div>
  );
}

function Planforslag({
  konsulentId,
  plan,
  aktiv,
  påNaviger,
  påLagret,
}: {
  konsulentId: string;
  plan: Plan;
  aktiv: boolean;
  påNaviger: () => void;
  påLagret: () => void;
}) {
  const router = useRouter();
  const [status, setStatus] = useState<"klar" | "lagrer" | "avslått">("klar");
  const [feil, setFeil] = useState("");
  const sum = plan.linjer.reduce((s, l) => s + l.timer, 0);
  const uker = [...new Set(plan.linjer.map((l) => l.ukenr))];

  async function godkjenn() {
    setStatus("lagrer");
    setFeil("");
    try {
      const res = await fetch(`/api/consultants/${konsulentId}/assistent/godkjenn`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ linjer: plan.linjer.map(({ dato, prosjektId, timer }) => ({ dato, prosjektId, timer })), erstatter: plan.erstatter }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).feil);
      påLagret();
      router.refresh();
    } catch (e) {
      setStatus("klar");
      setFeil((e instanceof Error && e.message) || "Kunne ikke legge inn planen.");
    }
  }

  return (
    <div className="mt-2 rounded-lg border border-surface-border bg-surface-card p-3">
      <div className="font-semibold">
        {plan.erstatter ? `Ny plan for uke ${plan.erstatter.ukenr}` : `Forslag for uke ${uker.join(" og ")}`} · {timer(sum)} t
      </div>
      {plan.erstatter && <p className="text-xs text-text-secondary">Erstatter planen på {timer(plan.erstatter.timer)} t for resten av uka.</p>}
      <ul className="mt-1.5 space-y-1">
        {plan.linjer.map((l) => (
          <li key={`${l.dato}-${l.prosjektId}`} className="flex justify-between gap-3">
            <span>
              <span className="capitalize">{l.ukedag}</span> {Number(l.dato.slice(8))}.{Number(l.dato.slice(5, 7))}. {l.prosjekt}
            </span>
            <span className="shrink-0 tabular-nums">{timer(l.timer)} t</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-text-secondary">
        Årsprognose: {tall(plan.prognoseFør * 100)} % → {tall(plan.prognoseEtter * 100)} %, regnet ut av appen.
        {plan.maks !== null && ` Høyst ${tall(plan.maks * 100)} % er mulig i år.`}
        {plan.justert && " Forslaget er tilpasset den ledige tiden din."}
      </p>
      {plan.lagret && (
        <p role="status" className="mt-2 flex flex-wrap items-center gap-1 font-medium">
          <Ikon navn="sjekk" className="h-4 w-4" /> {plan.erstatter ? "Planen er oppdatert." : "Lagt inn i planen."}
          <Link href={`/konsulent/${konsulentId}/planlegg?uke=${plan.mandag}`} onClick={påNaviger} className="lenke">
            Se planleggeren
          </Link>
        </p>
      )}
      {status === "avslått" && <p className="mt-2 text-text-secondary">Ikke lagt inn.</p>}
      {aktiv && !plan.lagret && status !== "avslått" && (
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" className="knapp knapp-primær py-1.5" disabled={status === "lagrer"} onClick={godkjenn}>
            {status === "lagrer" ? "Lagrer …" : plan.erstatter ? "Oppdater planen" : "Legg inn i planen"}
          </button>
          <button type="button" className="knapp knapp-sekundær py-1.5" disabled={status === "lagrer"} onClick={() => setStatus("avslått")}>
            Nei takk
          </button>
        </div>
      )}
      {feil && (
        <p role="alert" className="mt-2" style={{ color: "var(--status-critical)" }}>
          {feil}
        </p>
      )}
    </div>
  );
}
