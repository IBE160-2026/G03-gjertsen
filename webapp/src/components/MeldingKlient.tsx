"use client";

// Klientdeler av meldingssiden: skrive/svare, markere som lest og svare
// på bli-med-forespørsler.

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

async function post(url: string, body: unknown): Promise<{ ok: boolean; data: { feil?: string } }> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}

export function NyMelding({
  mottakere,
  base,
  fastMottaker,
}: {
  mottakere: { id: string; navn: string }[];
  base: string;
  fastMottaker?: string;
}) {
  const router = useRouter();
  const [til, setTil] = useState(fastMottaker ?? mottakere[0]?.id ?? "");
  const [tekst, setTekst] = useState("");
  const [feil, setFeil] = useState<string | null>(null);
  const [sender, setSender] = useState(false);
  if (!fastMottaker && mottakere.length === 0) return null;

  return (
    <form
      className={fastMottaker ? "mt-4 flex gap-2" : "space-y-2 kort p-3"}
      onSubmit={async (e) => {
        e.preventDefault();
        setSender(true);
        setFeil(null);
        const { ok, data } = await post("/api/meldinger", { tilId: til, tekst });
        setSender(false);
        if (!ok) return setFeil(data.feil ?? "Kunne ikke sende.");
        setTekst("");
        if (fastMottaker) router.refresh();
        else router.push(`${base}?med=${til}`);
      }}
    >
      {!fastMottaker && (
        <>
          <h2 className="text-sm font-medium">Ny melding</h2>
          <label htmlFor="mottaker" className="sr-only">Til</label>
          <select id="mottaker" value={til} onChange={(e) => setTil(e.target.value)} className="w-full felt">
            {mottakere.map((m) => (
              <option key={m.id} value={m.id}>{m.navn}</option>
            ))}
          </select>
        </>
      )}
      <label htmlFor={fastMottaker ? "svar" : "tekst"} className="sr-only">Melding</label>
      <textarea
        id={fastMottaker ? "svar" : "tekst"}
        value={tekst}
        onChange={(e) => setTekst(e.target.value)}
        rows={fastMottaker ? 1 : 3}
        placeholder={fastMottaker ? "Skriv et svar …" : "Skriv en melding …"}
        className="w-full flex-1 felt"
        required
      />
      <button disabled={sender || !tekst.trim()} className="knapp knapp-primær">
        {sender ? "Sender …" : "Send"}
      </button>
      {feil && <p role="alert" className="text-sm" style={{ color: "var(--status-critical)" }}>{feil}</p>}
    </form>
  );
}

/** Markerer samtalen som lest når den åpnes (PRD FR-3), og oppdaterer telleren. */
export function MarkerLest({ medId, antall }: { medId: string; antall: number }) {
  const router = useRouter();
  useEffect(() => {
    if (antall === 0) return;
    post("/api/meldinger/les", { medId }).then(() => router.refresh());
  }, [medId, antall, router]);
  return null;
}

export function ForespørselSvar({ forespørselId }: { forespørselId: string }) {
  const router = useRouter();
  const [feil, setFeil] = useState<string | null>(null);
  async function svar(s: "godta" | "avslå") {
    const { ok, data } = await post(`/api/foresporsler/${forespørselId}`, { svar: s });
    if (!ok) return setFeil(data.feil ?? "Kunne ikke svare.");
    router.refresh();
  }
  return (
    <div className="flex flex-wrap gap-2">
      <button onClick={() => svar("godta")} className="knapp px-3 py-1 text-xs text-white" style={{ background: "var(--status-good)" }}>
        ✓ Godta
      </button>
      <button onClick={() => svar("avslå")} className="knapp knapp-sekundær px-3 py-1 text-xs">
        Avslå
      </button>
      {feil && <span className="text-xs" style={{ color: "var(--status-critical)" }}>{feil}</span>}
    </div>
  );
}

/** Konsulentens «be om å bli med»-knapp på et ledig prosjekt (PRD FR-18). */
export function BliMedKnapp({ prosjektId, venter }: { prosjektId: string; venter: boolean }) {
  const router = useRouter();
  const [åpen, setÅpen] = useState(false);
  const [hilsen, setHilsen] = useState("");
  const [feil, setFeil] = useState<string | null>(null);
  if (venter) return <span className="text-sm text-text-secondary">Forespørsel sendt — venter på svar</span>;
  if (!åpen) {
    return (
      <button onClick={() => setÅpen(true)} className="knapp knapp-primær">
        Be om å bli med
      </button>
    );
  }
  return (
    <form
      className="flex w-full flex-wrap gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const { ok, data } = await post(`/api/prosjekter/${prosjektId}/bli-med`, { hilsen });
        if (!ok) return setFeil(data.feil ?? "Kunne ikke sende forespørselen.");
        router.refresh();
      }}
    >
      <label htmlFor={`hilsen-${prosjektId}`} className="sr-only">Hilsen (valgfri)</label>
      <input id={`hilsen-${prosjektId}`} value={hilsen} onChange={(e) => setHilsen(e.target.value)} placeholder="Kort hilsen (valgfri)" className="flex-1 felt" />
      <button className="knapp knapp-primær">Send forespørsel</button>
      <button type="button" onClick={() => setÅpen(false)} className="text-sm text-text-secondary hover:underline">Avbryt</button>
      {feil && <p role="alert" className="w-full text-sm" style={{ color: "var(--status-critical)" }}>{feil}</p>}
    </form>
  );
}
