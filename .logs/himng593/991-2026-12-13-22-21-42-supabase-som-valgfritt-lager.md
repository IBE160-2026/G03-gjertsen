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

## 2026-12-13 kl. 22:26 — HiMNg593

### Oppgave
Brukeren ba om å få appen «hostet på Supabase»: koble den til det nye Supabase-prosjektet og fylle databasen.

### Plan
- Bruke oppsettet fra forrige økt: `SUPABASE_DB_URL` og `DATA_BACKEND=supabase` i `webapp/.env.local`, deretter `npm run db:seed`.
- Verifisere lesing og skriving mot ekte Supabase.

### Resultat
- Prosjekt i `eu-west-1`, Session pooler på `aws-1-eu-west-1.pooler.supabase.com:5432`. `.env.local` er oppdatert (gitignorert).
- Databasen var tom før seeding. Seed ga 30 konsulenter, 3 ledere, 2 porteføljer, 8 prosjekter, 13 897 timeføringer, 312 planblokker og 2 meldinger.
- `next build` og 109 enhetstester er grønne. Appen lastet dataene på ca. 1,6 s, og fem innloggede sider for konsulent og leder svarte 200 med riktig navn.
- Skriving og sletting verifisert med en midlertidig testrad gjennom `lagring/supabase.ts` (raden er fjernet). Ikke testet gjennom skjemaene i nettleseren.
- Supabase sin sikkerhetssjekk ga bare INFO om RLS uten policyer, som er med vilje.
- Løste det åpne punktet om å teste mot ekte Supabase.

### Åpne punkter
- Selve Next.js-appen kjører fortsatt bare lokalt. Supabase hoster databasen, ikke Next.js-servere; en offentlig adresse krever en egen vert med én fast server.
- Databasepassordet ble delt i chatten og bør byttes i Supabase, og deretter i `webapp/.env.local`.

## 2026-12-13 kl. 22:28 — HiMNg593 (offentlig utgave, forberedt)

### Oppgave
Brukeren ville ha appen offentlig tilgjengelig på nett.

### Plan
- Render (gratis, én fast server) mot Supabase, beskrevet i `render.yaml`.
- Rette det som ikke ville virket bak en offentlig adresse.

### Resultat
- Nytt: `render.yaml`. Feltene er sjekket mot Renders skjema. `SUPABASE_DB_URL` limes inn i Render; integrasjonsnøklene er utelatt med vilje.
- Feil rettet: innlogging og utlogging sendte brukeren til `localhost` bak en proxy. Ny `webapp/src/lib/omdiriger.ts` bruker relativ adresse.
- Feil rettet: e2e-testene arvet `DATA_BACKEND=supabase` fra `.env.local` og ville skrevet til den ekte databasen. Slått av i `playwright.config.ts`.
- `tsc`, ESLint, 109 enhetstester og 12 e2e-tester er grønne. Antall rader i Supabase er uendret. Kodeendringene er ukommittert.
- Ikke testet: bygging på Linux/Render.

### Åpne punkter
- Deploy til Render gjenstår: koble repoet til Render, lim inn `SUPABASE_DB_URL` og test den offentlige adressen.

## 2026-12-13 kl. 22:40 — HiMNg593 (offentlig utgave, i drift)

### Oppgave
Publisere appen på Render og kontrollere den offentlige adressen.

### Plan
- Brukeren opprettet en Web Service i Render fra det offentlige repoet; innstillingene er lagt inn for hånd med samme verdier som i `render.yaml`.
- Teste innlogging, tilgang, lesing og skriving mot den offentlige adressen.

### Resultat
- Appen kjører på <https://g03-gjertsen.onrender.com/> fra commit `ffc8a0e`, med data i Supabase.
- Innlogging som konsulent, daglig leder og porteføljeleder virker, og en konsulent sendes bort fra ledersider.
- En test-timeføring ble lagret via den offentlige adressen, gjenfunnet i Supabase og slettet igjen. Antallet timeføringer er uendret (13 897).
- Databasepassordet er byttet, og `webapp/.env.local` er oppdatert. Det nye passordet er også delt i chatten.
- Løste det åpne punktet om deploy til Render.
- Etterpå: `DATA_BACKEND=supabase` er fjernet fra `webapp/.env.local`, så den lokale appen bruker JSON-filene og ikke deler database med den offentlige. `SUPABASE_DB_URL` er beholdt for `npm run db:seed`.

### Åpne punkter
- Bytt databasepassordet til et som ikke er delt i chat, og oppdater det i Render og `webapp/.env.local`.

## 2026-12-14 kl. 22:06 — HiMNg593

### Oppgave
Bytte databasepassordet, siden det gamle var delt i en KI-chat.

### Plan
- Niklas bytter passordet i Supabase og oppdaterer Render. Deretter kontrolleres den offentlige siden.

### Resultat
- Det gamle passordet avvises av databasen.
- Den offentlige siden svarer med data og har den nye bunnteksten uten studentnummer.
- `webapp/.env.local` har fortsatt det gamle passordet. Det påvirker ikke den lokale appen, som bruker JSON-filer.

### Åpne punkter
Ingen.
