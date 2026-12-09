// Meldinger (PRD §4.7): samtaler gruppert per person, med svar og — for
// porteføljeledere — knapper for å godta/avslå bli-med-forespørsler.
// Brukes av både konsulent- og ledersiden.
import Link from "next/link";
import { hentForespørsler, hentMeldinger } from "@/lib/store";
import { gyldigeMottakere, hentAlleBrukere } from "@/lib/tilgang";
import type { Bruker } from "@/lib/types";
import { ForespørselSvar, MarkerLest, NyMelding } from "./MeldingKlient";

export function Meldinger({ bruker, med, base }: { bruker: Bruker; med?: string; base: string }) {
  const navn = new Map(hentAlleBrukere().map((b) => [b.id, b.navn]));
  const meldinger = hentMeldinger(bruker.id).sort((a, b) => (a.sendt < b.sendt ? -1 : 1));
  const forespørsler = new Map(hentForespørsler().map((f) => [f.id, f]));
  const mottakere = gyldigeMottakere(bruker);

  // Samtaler: alle personer man har utvekslet meldinger med, nyeste først.
  const samtaler = new Map<string, { siste: string; uleste: number; tekst: string }>();
  for (const m of meldinger) {
    const motpart = m.fraId === bruker.id ? m.tilId : m.fraId;
    const s = samtaler.get(motpart) ?? { siste: "", uleste: 0, tekst: "" };
    s.siste = m.sendt;
    s.tekst = m.tekst;
    if (m.tilId === bruker.id && !m.lest) s.uleste++;
    samtaler.set(motpart, s);
  }
  const sortert = [...samtaler.entries()].sort((a, b) => (a[1].siste < b[1].siste ? 1 : -1));
  const tråd = med ? meldinger.filter((m) => m.fraId === med || m.tilId === med) : [];
  const kanSvare = med && (mottakere.includes(med) || samtaler.has(med));

  return (
    <div className="grid gap-5 md:grid-cols-[18rem_1fr]">
      <aside className="space-y-3">
        <NyMelding mottakere={mottakere.map((id) => ({ id, navn: navn.get(id) ?? id }))} base={base} />
        <nav aria-label="Samtaler">
          <ul className="divide-y divide-surface-border kort">
            {sortert.length === 0 && <li className="px-3 py-3 text-sm text-text-secondary">Ingen samtaler ennå.</li>}
            {sortert.map(([id, s]) => (
              <li key={id}>
                <Link
                  href={`${base}?med=${id}`}
                  aria-current={id === med ? "page" : undefined}
                  className={`block px-3 py-2.5 text-sm hover:bg-background ${id === med ? "bg-background" : ""}`}
                >
                  <div className="flex justify-between gap-2">
                    <span className={s.uleste ? "font-semibold" : "font-medium"}>{navn.get(id) ?? id}</span>
                    {s.uleste > 0 && (
                      <span className="rounded-full bg-brand px-1.5 text-xs text-white">
                        {s.uleste}
                        <span className="sr-only"> uleste</span>
                      </span>
                    )}
                  </div>
                  <div className="truncate text-text-secondary">{s.tekst}</div>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </aside>

      <section aria-label="Samtale" className="kort p-4">
        {!med ? (
          <p className="text-sm text-text-secondary">Velg en samtale, eller skriv en ny melding.</p>
        ) : (
          <>
            <MarkerLest medId={med} antall={tråd.filter((m) => m.tilId === bruker.id && !m.lest).length} />
            <h2 className="mb-3 font-medium">{navn.get(med) ?? med}</h2>
            <ol className="space-y-3">
              {tråd.map((m) => {
                const fraMeg = m.fraId === bruker.id;
                const f = m.forespørselId ? forespørsler.get(m.forespørselId) : undefined;
                return (
                  <li key={m.id} className={`flex ${fraMeg ? "justify-end" : "justify-start"}`}>
                    <div className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${fraMeg ? "bg-brand-soft" : "bg-background"}`}>
                      <p>{m.tekst}</p>
                      {f && (
                        <div className="mt-2">
                          {f.status === "venter" && !fraMeg ? (
                            <ForespørselSvar forespørselId={f.id} />
                          ) : (
                            <span className="text-xs text-text-secondary">
                              Forespørsel: {f.status === "venter" ? "venter på svar" : f.status}
                            </span>
                          )}
                        </div>
                      )}
                      <p className="mt-1 text-xs text-text-secondary">{m.sendt.replace("T", " ").slice(0, 16)}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
            {kanSvare ? <NyMelding mottakere={[]} base={base} fastMottaker={med} /> : null}
          </>
        )}
      </section>
    </div>
  );
}
