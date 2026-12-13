import { omdiriger } from "@/lib/omdiriger";
import { BRUKER_COOKIE } from "@/lib/tilgang";

export const dynamic = "force-dynamic";

export async function GET() {
  const svar = omdiriger("/");
  svar.cookies.delete(BRUKER_COOKIE);
  return svar;
}
