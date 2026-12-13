// Kjøres én gang når Next.js-serveren starter, før den tar imot forespørsler.
// Med DATA_BACKEND=supabase lastes dataene fra Supabase inn i minnet her,
// slik at datalaget (store.ts) kan svare synkront (se lagring/supabase.ts).

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const supabase = await import("./lib/lagring/supabase");
  if (!supabase.brukerSupabase()) return;
  const start = Date.now();
  await supabase.lastInn();
  console.log(`[supabase] Data lastet fra Supabase på ${Date.now() - start} ms.`);
}
