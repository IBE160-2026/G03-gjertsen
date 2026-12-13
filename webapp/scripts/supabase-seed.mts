// Oppretter tabellene i Supabase og fyller dem med testdataen fra data/seed/.
//
//   npm run db:seed
//
// Leser SUPABASE_DB_URL fra .env.local. Alt som ligger i tabellene fra før,
// slettes og erstattes, så databasen starter på samme utgangspunkt som en
// fersk klone med JSON-filer.

import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { kobleTil, SKJEMA_SQL, TABELLER } from "../src/lib/lagring/supabase.ts";

const rot = join(dirname(fileURLToPath(import.meta.url)), "..");
const envFil = join(rot, ".env.local");
if (existsSync(envFil)) process.loadEnvFile(envFil);
const seedDir = process.env.DATA_SEED_DIR ?? join(rot, "data", "seed");

const sql = await kobleTil();
try {
  for (const setning of SKJEMA_SQL) await sql.unsafe(setning);

  await sql.begin(async (tx) => {
    for (const [fil, tabell] of Object.entries(TABELLER)) {
      const rader = JSON.parse(readFileSync(join(seedDir, fil), "utf-8")) as { id: string }[];
      await tx`delete from ${tx(tabell)}`;
      // Innsatt i biter, så en tabell med ~14 000 rader ikke blir én kjempespørring.
      for (let i = 0; i < rader.length; i += 1000) {
        const bit = rader.slice(i, i + 1000).map((r, j) => ({ id: r.id, nr: i + j + 1, data: JSON.stringify(r) }));
        await tx`insert into ${tx(tabell)} (id, nr, data)
                 select id, nr, data::jsonb from json_to_recordset(${tx.json(bit)}::json)
                 as x(id text, nr bigint, data text)`;
      }
      console.log(`${tabell.padEnd(13)} ${rader.length} rader`);
    }
    const meta = readFileSync(join(seedDir, "meta.json"), "utf-8");
    await tx`insert into meta (id, data) values (1, ${tx.json(JSON.parse(meta))})
             on conflict (id) do update set data = excluded.data`;
  });
  console.log("Ferdig. Start appen med DATA_BACKEND=supabase i .env.local.");
} finally {
  await sql.end();
}
