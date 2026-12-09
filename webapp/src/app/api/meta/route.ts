import { NextResponse } from "next/server";
import { hentMeta, hentAsOfDate } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  // asOfDate er den som faktisk brukes (inkl. ev. AS_OF_DATE-overstyring).
  return NextResponse.json({ ...hentMeta(), asOfDate: hentAsOfDate() });
}
