# Faktureringsassistent – arkitektur, teknologi og nøkler

Oversikt over `webapp/` i G03 (IBE160 Programmering med KI), skrevet etter samme mal som `technology.md` (Website V2),
slik at oppsettet kan forstås, kjøres og gjenskapes. Hentet fra koden og dokumentasjonen i repoet (`webapp/package.json`,
`webapp/.env.example`, `next.config.ts`, `playwright.config.ts`, `src/lib/*`, `webapp/README.md`).
**Ingen hemmeligheter er lest eller gjengitt** – bare navnene på variablene.

---

## 1. Hva systemet er

En tilleggsløsning til timeførings- og regnskapssystemer for konsulenthus. Konsulenter ser hvor de står mot
faktureringsmålet, planlegger ukene visuelt og fører dagen ved å dra blokker inn i en ramme. Ledere (daglig leder og
porteføljeledere) ser avvik og ledig kapasitet og kan få folk over på prosjekter som trenger dem. Kravene står i PRD-en
(`_bmad-output/planning-artifacts/prds/`).

Appen er **én Next.js-applikasjon** (UI og API i samme prosess), med et fil-basert datalag (eller valgfritt **Supabase/PostgreSQL**) og **simulert testdata**
(30 konsulenter, 2 porteføljeledere og 1 daglig leder, timelister for hele 2026).

**Viktige prinsipper:**
- *Zero-config:* appen kjører fullt ut uten noen nøkler. Hver integrasjon (Claude, Clockify, Tripletex) er valgfri og
  slås på med miljøvariabler. Uten nøkkel vises ikke funksjonen, eller så brukes en regelbasert reserve.
- *Tallene eies av koden, ikke av KI:* faktureringsgrad, varsler og prognoser beregnes med rene, testede funksjoner.
  Språkmodellen får bare omformulere et ferdig hint, og svar der et tall er endret forkastes.
- *Tilgang sjekkes på serveren:* hver side og hvert API-kall sjekker rolle og synsfelt. En konsulent ser bare seg selv,
  og en leder kan se, men aldri føre timer eller planlegge for en konsulent.

---

## 2. Runtime-arkitektur

```
Nettleser (desktop / mobil)
   │  HTTP (localhost:3000)
   ▼
┌──────────────────────────────────────────────┐
│ Next.js 16 (App Router, én Node-prosess)     │
│                                              │
│  Sider (server components)  ─┐               │
│  Klientkomponenter (dnd-kit) │  /api/* route │
│                              ▼  handlers     │
│  src/lib: tilgang → domain/kapasitet/calc    │
│           validering/dag → store             │
└──────┬──────────────┬──────────────┬─────────┘
       ▼              ▼              ▼
 data/runtime/   Anthropic API   Clockify API      Tripletex API
 (JSON-filer)    (valgfri)       (valgfri, les)    (valgfri, les + skriv)
  eller Supabase (PostgreSQL, valgfri)
       ▲
 data/seed/ (versjonskontrollert, kopieres ved første start / `npm run db:seed`)
```

| Del | Rolle | Ekstern? |
| --- | --- | --- |
| Next.js-app | Sider, API-ruter (`src/app/api/*`), tilgangssjekk, beregninger | nei (lokal prosess) |
| `data/seed/` | Simulert testdata, generert av `npm run seed`, i git | nei |
| `data/runtime/` | Kopi appen leser og skriver til, gitignorert | nei |
| Supabase | Database i stedet for `data/runtime/` når `DATA_BACKEND=supabase` | ja, valgfri |
| Anthropic (Claude) | Omformulerer hint, og svarer i «Snakk om uka di» | ja, valgfri |
| Clockify | Henter timer for én koblet konsulent | ja, valgfri |
| Tripletex | Henter timer og skriver timer ført i appen, for én koblet konsulent | ja, valgfri |

### Tillits- og tilgangsmodell
- **Innlogging (kursforsøk):** man velger en testbruker på startsiden, uten passord. Brukeren huskes i en
  `httpOnly`-cookie (`bruker`, `sameSite=lax`). Dette er bevisst forenklet og må byttes ut før ekte bruk (se kapittel 8).
- **Roller:** `konsulent`, `porteføljeleder`, `daglig-leder`. Hierarkiet er daglig leder → porteføljeledere (via
  porteføljer) → konsulenter (via hovedprosjektets portefølje). `src/lib/tilgang.ts` avgjør synsfeltet, og `side.ts`
  sender brukeren til startsiden ved manglende tilgang. Serveren rendrer aldri data utenfor synsfeltet.
- **Integrasjonsnøkler tilhører én person:** hver integrasjon kobles derfor til én konsulent (`*_KONSULENT_ID`), og
  timer hentes og skrives bare for den.
- **«I dag»:** alle beregninger regner fra `hentAsOfDate()`. Standard er seed-dataens dato (29.10.2026) for en
  reproduserbar demo. `AS_OF_DATE=idag` gir dagens dato. Føringer etter «i dag» lagres, men skjules til datoen er nådd.

---

## 3. Server- og domenelag (`webapp/src/lib/`, `src/app/api/`)

| Område | Valg |
| --- | --- |
| Språk/runtime | **TypeScript 5** på **Node.js** ≥ 20.9 (testet med Node 26), pakkehåndtering **npm** (`package-lock.json`) |
| Web-rammeverk | **Next.js 16** route handlers (`src/app/api/**/route.ts`), `force-dynamic` der data endres |
| Datalag | `store.ts`: standard er JSON-filer med mellomlager per fil (mtime). Med `DATA_BACKEND=supabase` lagres de samme dataene i **Supabase (PostgreSQL)** via driveren **`postgres`** (`lagring/supabase.ts`): én tabell per samling (`id`, `nr`, `data jsonb`), alt lastes inn i minnet ved oppstart (`src/instrumentation.ts`), og hver endring lagres straks i bakgrunnen som én transaksjon. Funksjonene, ikke lagringsformatet, er kontrakten mot resten av appen |
| Skjemaendringer | `skjemaVersjon` i `meta.json`. En eldre runtime-kopi flyttes til `data/runtime-backup-<tid>/` og erstattes. Supabase-tabellene lages og fylles av `npm run db:seed` (`scripts/supabase-seed.mts`) |
| Beregninger | Rene funksjoner: `calc.ts` (faktureringsgrad, varsel, hint), `kapasitet.ts` (tilgjengelig tid, planfordeling, prognose), `innsikt.ts` (måneder og trender), `calendar.ts` (virkedager, norske helligdager via påske-algoritmen) |
| Validering | `validering.ts` og `dag.ts`: ikke føre fram i tid, bare inneværende år, maks per dag, lagring av en hel dag |
| KI | **`@anthropic-ai/sdk`** mot **`claude-haiku-5-5`** (`llm.ts`): 8 s timeout, ingen retry, tallkontroll av svaret, regelbasert mal som reserve |
| Integrasjoner | `integrasjoner/clockify.ts` (REST, `X-Api-Key`), `integrasjoner/tripletex.ts` (sesjonstoken fra consumer + employee token, Basic auth), `konfig.ts` (kobling til konsulent), `skriv.ts` (skriving til Tripletex), `sync.ts` (speiler hentede føringer inn, idempotent på ekstern id) |
| Samarbeid | `samarbeid.ts`: meldinger, ledige prosjekter, bli-med-forespørsler |
| Testdata | `scripts/generate-seed.mts`: seedet RNG (mulberry32), reproduserbart, bare oppdiktede personer |
| Tester | **Vitest** (109 enhetstester: beregningsregler mot fasiteksemplene, kapasitet, tilgang, validering, datalag/synk, Clockify, Tripletex med innspilte svar, LLM) |

**API-ruter (utvalg):** `/api/login`, `/api/logout`, `/api/consultants/[id]/timesheet`, `/dag/[dato]`, `/planblokker`,
`/sync/[kilde]`, `/tripletex/send`, `/api/prosjekter/[pid]/apen` og `/bli-med`, `/api/meldinger`, `/api/foresporsler/[fid]`,
`/api/hint/rephrase`, `/api/consultants/[id]/assistent` (samtale) og `…/assistent/godkjenn` (lagrer et godkjent ukeforslag), `/api/meta`.

**Datamodell (`types.ts`):** `Consultant` (med individuelt mål), `Leader` (rolle), `Portfolio`, `Project` (fakturerbar,
portefølje, ev. «ledig»), `TimeEntry` (`fakturerbar | internt | ferie | sykdom`, ev. `kilde` og `eksternId`),
`PlanBlokk` (`uke | dag`), `Melding`, `BliMedForespørsel`.

**Mønstre å ta med:**
- Beregninger som rene funksjoner som også kjøres i nettleseren, slik at planleggeren regner likt med serveren.
- Ny timekilde (Harvest, Toggl, CSV …) = ny fil i `integrasjoner/` som gir samme `EksternFøring`-format.
- Synk matcher på `(kilde, eksternId)`: ingen duplikater, og endringer og slettinger i kilden speiles. Manuelt førte timer røres aldri.
- Feiler skriving til Tripletex, blir føringen liggende merket «ikke sendt» med begrunnelse og kan sendes på nytt.

---

## 4. Frontend (`webapp/src/app/`, `src/components/`)

| Område | Valg |
| --- | --- |
| Rammeverk | **Next.js 16** (App Router), **React 19**, TypeScript 5 |
| Stil/UI | **Tailwind CSS v4** (via `@tailwindcss/turbopack`), egne designtokens i `globals.css`, egne komponenter (ingen UI-bibliotek) |
| Drag and drop | **`@dnd-kit/core`**: planleggeren (ukekalender som i Outlook) og dagsrammen på 7,5 timer |
| Data | Server components leser direkte fra `src/lib`; klientkomponenter kaller `/api/*` med `fetch` |
| Responsivt | Mobilbredde uten sidelengs scrolling (`useBredde.ts`, egen e2e-test) |
| Tester | **Playwright** (12 e2e-tester, desktop Chrome og Pixel 7): dra-og-slipp, skjemaer, tilgang, mobil |

**Struktur:** `app/konsulent/[id]/` (oversikt, `planlegg`, `dag`, `innsikt`, `prosjekter`, `meldinger`),
`app/leder/[id]/` (teamoversikt, `kapasitet`, `konsulent/[konsulentId]`, `prosjekter`, `meldinger`), `app/api/`,
`components/` (AppShell, nøkkeltall, hint, forslag, meldinger, tidslinje, ukehistorikk).

---

## 5. Infrastruktur og drift

| Del | Valg |
| --- | --- |
| Lokal kjøring | `npm install` → `npm run dev` (<http://localhost:3000>). Ingen Docker, database eller kontoer trengs |
| Produksjonsbygg | `npm run build` → `npm run start` |
| Data | JSON-filer på disk (`data/runtime/`), slett mappa for å starte på nytt fra seed. Eller Supabase (gratis prosjekt, Session pooler-tilkobling): `npm run db:seed` tilbakestiller til seed. Tabellene har RLS på uten policyer, så Supabase sitt offentlige REST-API når dem ikke |
| E2E-miljø | Playwright bygger og starter appen selv på port 3210 med egen datakatalog (`data/e2e-runtime/`) og tomme nøkler |
| Kvalitet | `npm run test`, `npm run test:e2e`, `npm run lint` (ESLint 9 + `eslint-config-next`), `tsc --noEmit` |
| Versjonskontroll | GitHub. Hver arbeidsøkt dokumenteres i `.logs/<bruker>/` (sesjonslogg-skillen), åpne punkter i `issues.md` |
| Hosting | **Ingen** – appen kjøres lokalt i kursforsøket. Se kapittel 8 for hva som trengs for drift |

---

## 6. Nøkler og miljøvariabler

Legende: 🔴 hemmelig (aldri i git/`NEXT_PUBLIC_*`) · 🟡 ikke-hemmelig konfig · ⚪ valgfri (appen virker uten).
Alt legges i `webapp/.env.local` (gitignorert, verifisert med `git check-ignore`). Mal: `webapp/.env.example`.
Start `npm run dev` på nytt etter endringer. Appen bruker **ingen** `NEXT_PUBLIC_*`-variabler – nøklene leses bare på serveren.

### 6.1 KI

| Variabel | Type | Hvor får du den | Merknad |
| --- | --- | --- | --- |
| `ANTHROPIC_API_KEY` | 🔴 ⚪ | console.anthropic.com → API Keys | Tom = regelbaserte svar. Tak på 300 kall per dag (`AI_MAKS_PER_DAG`). Modell `claude-haiku-5-5` er satt i koden |

### 6.2 Clockify (henter timer)

| Variabel | Type | Hvor | Merknad |
| --- | --- | --- | --- |
| `CLOCKIFY_API_KEY` | 🔴 ⚪ | app.clockify.me → Preferences → Advanced → API keys | Verifisert mot ekte konto |
| `CLOCKIFY_KONSULENT_ID` | 🟡 | id fra testdataen, f.eks. `k1` | Bare denne konsulenten får «Hent timer fra Clockify» |
| `CLOCKIFY_WORKSPACE_ID` | 🟡 ⚪ | Clockify | Standard: nøkkeleierens aktive arbeidsområde |

### 6.3 Tripletex (henter og skriver timer)

| Variabel | Type | Hvor | Merknad |
| --- | --- | --- | --- |
| `TRIPLETEX_CONSUMER_TOKEN` | 🔴 ⚪ | registrering som API-konsument (testmiljø) | Begge tokens kreves. Verifisert live mot testmiljøet |
| `TRIPLETEX_EMPLOYEE_TOKEN` | 🔴 ⚪ | Tripletex → Innstillinger → API-tilgang (rett til timeføring) | |
| `TRIPLETEX_KONSULENT_ID` | 🟡 | f.eks. `k1` | Timer skrives bare for denne |
| `TRIPLETEX_BASE_URL` | 🟡 ⚪ | – | Standard `https://api-test.tripletex.tech/v2` |

### 6.4 App og data

| Variabel | Type | Merknad |
| --- | --- | --- |
| `AS_OF_DATE` | 🟡 ⚪ | «I dag». Tom = seed-dataens dato (2026-10-29), `idag` = dagens dato, eller en ISO-dato |
| `DATA_SEED_DIR` / `DATA_RUNTIME_DIR` | 🟡 ⚪ | Overstyrer datakatalogene (brukes av testene) |
| `DATA_BACKEND` | 🟡 ⚪ | Tom = JSON-filer, `supabase` = Supabase |
| `SUPABASE_DB_URL` | 🔴 ⚪ | Supabase → Connect → Connection String → Session pooler, med databasepassordet. Brukes av appen og `npm run db:seed` |

---

## 7. Konkrete kontoer/tjenester for å replikere

| # | Tjeneste | Brukes til | Påkrevd? |
| --- | --- | --- | --- |
| 1 | **Node.js + npm** | kjøre og bygge appen | ja |
| 2 | **GitHub** | repo | ja |
| 3 | **Anthropic Console** | omformulering av hint | valgfritt |
| 4 | **Clockify** (gratis) | hente timer | valgfritt |
| 5 | **Tripletex testkonto** | hente og skrive timer. Prosjektene må finnes i Tripletex med samme navn som i appen | valgfritt |
| 6 | **Supabase** (gratis) | database i stedet for JSON-filer | valgfritt |

Minimum for en fungerende demo: **ingen** nøkler. `npm install && npm run dev`.

---

## 8. Sjekkliste ved replikering / veien mot produksjon

1. Klon repoet, kjør `npm install` og `npm run dev` i `webapp/`. Kjør `npm run test` og `npm run test:e2e` (første gang:
   `npx playwright install chromium`).
2. Ta med zero-config-prinsippet: hver ny integrasjon må være valgfri og ha en reserve.
3. Kopier `.env.example` til `.env.local` for integrasjonene. Bruk egne nøkler, og legg aldri nøkler i git eller i `NEXT_PUBLIC_*`.
4. Sett `AS_OF_DATE=idag` når ekte timer hentes, ellers teller de ikke med.
5. **Før ekte bruk (ikke gjort i kursforsøket):**
   - Bytt testbruker-innloggingen mot ekte autentisering (f.eks. SSO/OIDC mot selskapets identitetsleverandør).
   - Gjør Supabase til eneste lager og `store.ts` asynkron, slik at hver forespørsel leser fra databasen. I dag holder
     appen en kopi i minnet, som bare fungerer med én server, og samtidig skriving fra flere brukere håndteres ikke.
   - Én koblet konsulent per nøkkel må erstattes av OAuth eller nøkkel per bruker for Clockify og Tripletex.
   - Velg hosting (f.eks. en Node-plattform eller container) og legg hemmeligheter i plattformens secret store.
   - Synkroniser prosjektlista mot Tripletex (i dag må et prosjekt finnes med samme navn der før timer kan skrives til det).
