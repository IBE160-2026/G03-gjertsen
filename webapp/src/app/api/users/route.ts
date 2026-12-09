// Testbrukerne appen kan "logges inn" som (PRD FR-20). Lista er offentlig —
// den erstatter ekte autentisering i kursforsøket.
import { NextResponse } from "next/server";
import { hentAlleBrukere } from "@/lib/tilgang";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(hentAlleBrukere());
}
