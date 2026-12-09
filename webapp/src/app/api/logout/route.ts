import { NextResponse, type NextRequest } from "next/server";
import { BRUKER_COOKIE } from "@/lib/tilgang";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const svar = NextResponse.redirect(new URL("/", req.url));
  svar.cookies.delete(BRUKER_COOKIE);
  return svar;
}
