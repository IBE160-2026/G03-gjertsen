import { NextResponse } from "next/server";

/**
 * Omdirigering med relativ adresse. Bak en proxy (f.eks. Render) er `req.url`
 * serverens interne adresse (localhost), så en absolutt adresse laget av den
 * ville sendt brukeren feil.
 */
export function omdiriger(sti: string): NextResponse {
  return new NextResponse(null, { status: 307, headers: { Location: sti } });
}
