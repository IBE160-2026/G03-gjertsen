// Interfacet konsulenten bruker for å føre timer. Tar imot én dags
// timeføring og gir tilbake en oppdatert snapshot, slik at UI-et kan
// oppdatere tallene uten en full sideomlasting.
import { NextResponse } from "next/server";
import { leggTilTimeføring, hentKonsulent } from "@/lib/store";
import { beregnSnapshot } from "@/lib/domain";
import type { TimeEntryType } from "@/lib/types";

export const dynamic = "force-dynamic";

const GYLDIGE_TYPER: TimeEntryType[] = ["fakturerbar", "internt", "ferie", "sykdom"];

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!hentKonsulent(id)) {
    return NextResponse.json({ feil: "Fant ikke konsulenten." }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ feil: "Ugyldig forespørsel." }, { status: 400 });
  }

  const { dato, prosjektId, timer, type } = body as {
    dato?: string;
    prosjektId?: string | null;
    timer?: number;
    type?: string;
  };

  if (!dato || !/^\d{4}-\d{2}-\d{2}$/.test(dato)) {
    return NextResponse.json({ feil: "Dato må være på formen YYYY-MM-DD." }, { status: 400 });
  }
  if (typeof timer !== "number" || timer <= 0 || timer > 24) {
    return NextResponse.json({ feil: "Timer må være et tall mellom 0 og 24." }, { status: 400 });
  }
  if (!type || !GYLDIGE_TYPER.includes(type as TimeEntryType)) {
    return NextResponse.json(
      { feil: `Type må være en av: ${GYLDIGE_TYPER.join(", ")}.` },
      { status: 400 },
    );
  }
  if (type === "fakturerbar" && !prosjektId) {
    return NextResponse.json(
      { feil: "Fakturerbare timer må ha et valgt prosjekt." },
      { status: 400 },
    );
  }

  const entry = leggTilTimeføring({
    konsulentId: id,
    dato,
    prosjektId: type === "fakturerbar" ? (prosjektId ?? null) : null,
    timer,
    type: type as TimeEntryType,
  });

  return NextResponse.json({ entry, snapshot: beregnSnapshot(id) }, { status: 201 });
}
