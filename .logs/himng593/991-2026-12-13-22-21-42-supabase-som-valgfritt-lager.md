# Supabase som valgfritt lager

## 2026-12-13 kl. 22:21 — HiMNg593

### Oppgave
Brukeren ville ha appen «på Supabase». Valgt sammen med brukeren: Supabase som valgfritt lager ved siden av JSON-filene, som fortsatt er standard, siden fristen er 15.12. Brukeren har ikke Supabase-prosjekt ennå og lager det selv.

### Plan
- Datalaget (`store.ts`) kalles synkront fra 21 filer. I stedet for å gjøre alt asynkront: last alle tabellene inn i minnet ved oppstart (`src/instrumentation.ts`, som Next.js venter på før første forespørsel), les synkront derfra, og lagre hver endring i Supabase i bakgrunnen.
- Én tabell per samling (`id`, `nr`, `data jsonb`) pluss `meta`. RLS på uten policyer, slik at Supabase sitt offentlige REST-API ikke når tabellene.
- Skript `npm run db:seed` som lager tabellene og fyller dem med testdataen.
- Verifisere mot en lokal Postgres (PGlite) i scratchpad, siden brukeren ikke har Supabase-prosjekt ennå.

### Resultat
- Nytt: `webapp/src/lib/lagring/supabase.ts` (tilkobling med driveren `postgres` 3.4, minnekopi på `globalThis`, endringer lagres som én transaksjon i kø), `webapp/src/instrumentation.ts`, `webapp/scripts/supabase-seed.mts`, `npm run db:seed`.
- `store.ts`: `lesJSON`/`skrivJSON` går til Supabase når `DATA_BACKEND=supabase`. Ellers uendret.
- Verifisert mot lokal PGlite: seed ga 13 897 timeføringer m.m., data lagret som jsonb-objekter, RLS på. Appen lastet dataene på 33–46 ms, sidene svarte 200, en ny føring havnet i databasen, og etter omstart kunne den slettes og forsvant fra databasen. En midlertidig Vitest-test (ikke committet) kjørte legg til, endre, planblokk og Clockify-synk, omstart og opprydding mot databasen: grønn.
- `tsc`, ESLint, 109 enhetstester, 12 e2e-tester og `next build` er grønne.
- Dokumentert i `.env.example`, `webapp/README.md` og `architecture/technology-faktureringsassistent.md`.
- Begrensning (dokumentert): endringer gjort direkte i databasen vises først etter omstart, og oppsettet fungerer bare med én server. Feiler en lagring, logges den, men prøves ikke på nytt.

### Åpne punkter
- Supabase-prosjektet er ikke laget. Brukeren må lage det, legge `SUPABASE_DB_URL` i `.env.local`, kjøre `npm run db:seed` og teste med `DATA_BACKEND=supabase` mot ekte Supabase.
