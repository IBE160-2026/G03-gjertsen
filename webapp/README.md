# Faktureringsassistent — webapp

En tilleggsløsning til timeførings- og regnskapssystemer for konsulenthus:
konsulenter ser hvor de står mot faktureringsmålet, planlegger ukene visuelt
og fører dagen ved å dra blokker inn i en ramme; ledere ser avvik og ledig
kapasitet og kan få folk over på prosjekter som trenger dem.

Kravene appen implementerer står i PRD-en:
`_bmad-output/planning-artifacts/prds/prd-ibe-160-ai-project-2026-12-09/prd.md`
(beregningsreglene i product brief'en, «Beregningsregler»). Appen leveres med
**simulert testdata**: 30 konsulenter, 2 porteføljeledere og 1 daglig leder.

## Kjøre lokalt

Krever Node.js 20.9+ (testet med Node 26). Ingen nøkler eller betalte kontoer
er nødvendig.

```bash
npm install
npm run dev
```

Åpne <http://localhost:3000> og velg en testbruker (ingen passord):

| Testbruker | Rolle | Ser |
|---|---|---|
| Line Haugen | Daglig leder | Hele selskapet |
| Ola Berg | Porteføljeleder, «Bank og handel» | Konsulentene i porteføljen; kan merke prosjekter som ledige |
| Kari Lunde | Porteføljeleder, «Helse og offentlig» | Som over, for sin portefølje |
| 30 konsulenter (f.eks. Vilde Andersen) | Konsulent | Bare seg selv |

Testbrukeren huskes i en cookie, og **serveren** sjekker tilgangen på hver side
og hvert API-kall — en konsulent får ikke se andres data, og en leder kan se,
men aldri føre timer eller planlegge for en konsulent.

### Hva du kan prøve

- **Konsulent → Oversikt:** nøkkeltall, fakturert per uke mot ukemål, de neste ukene, meldinger, og **forslag med handlinger** — f.eks. «Si fra til Ola» når du har ledig tid (ferdigskrevet melding du kan endre), prosjektet fra din sterkeste periode, eller ledige prosjekter.
- **Planlegg:** en ukekalender som i Outlook — dra et prosjekt inn på en dag, eller i «Hele uka»-raden for å fordele timer over uka; dra i nederste kant av en blokk for å endre lengden, og dra blokker mellom dager. Ledig tid er rød, og ukestripa viser hvilke uker som har ledig tid. «Måned» viser alle ukene samlet. «Flere prosjekter» viser alle prosjekter i selskapet, og «+ Nytt prosjekt» oppretter et nytt. «+ Legg til» gjør det samme uten mus.
- **Før timer:** dra blokker inn i dagsrammen på 7,5 timer (også fra «Flere prosjekter» eller et nytt prosjekt), dra i høyre kant (eller bruk −/+) for å endre lengden, og lagre dagen.
- **Innsikt:** faktureringsgrad per måned og trender — bare konsulenten selv ser dette.
- **Ledige prosjekter:** be om å bli med; porteføljelederen godtar eller avslår under Meldinger.
- **Leder → Teamoversikt / Kapasitet / Prosjekter / Meldinger.**

Første gang appen kjører kopieres seed-dataen fra `data/seed/` (versjonskontrollert)
til `data/runtime/` (gitignorert) — det er `data/runtime/` appen leser og skriver
til, slik at en demo-sesjon aldri gjør git-treet skittent. Slett `data/runtime/`
for å starte på nytt. Endres filformatet (`skjemaVersjon` i `data/seed/meta.json`),
flyttes en gammel runtime-kopi automatisk til `data/runtime-backup-<tid>/`.

### Supabase i stedet for JSON-filer (valgfritt)

Dataene kan lagres i en Supabase-database (PostgreSQL) i stedet for i
`data/runtime/`:

1. Lag et gratis prosjekt på <https://supabase.com>.
2. Under **Connect → Connection String**, velg **Session pooler** og kopier
   adressen. Legg den i `.env.local` som `SUPABASE_DB_URL`, med
   databasepassordet i stedet for `[YOUR-PASSWORD]`.
3. Kjør `npm run db:seed`. Det lager tabellene og fyller dem med testdataen
   (kjøres det på nytt, tilbakestilles databasen til testdataen).
4. Sett `DATA_BACKEND=supabase` i `.env.local` og start `npm run dev` på nytt.
   Serverloggen viser «Data lastet fra Supabase».

Hver samling (konsulenter, timeføringer osv.) er en tabell med én rad per
objekt. Ved oppstart lastes alt inn i minnet, og hver endring lagres i
Supabase med en gang i bakgrunnen. Endringer gjort direkte i databasen mens
appen kjører, vises derfor først etter omstart. Tabellene har RLS slått på
uten policyer, så de er stengt for Supabase sitt offentlige REST-API.
Testene bruker alltid JSON-filene.

## API-nøkler (valgfrie)

Appen trenger **ingen** nøkler. Integrasjonene slås på ved å kopiere
`.env.example` til `.env.local` (gitignorert) og fylle inn. Alle variablene og
hvor du får nøklene er forklart i `.env.example`; kort oppsummert:

| Variabel | Hva den gjør |
|---|---|
| `ANTHROPIC_API_KEY` | «Be AI om et friskere hint» omformulerer hintet med Claude (`claude-haiku-5-5`). Svar der et tall er endret forkastes, og malen brukes. Nøkkelen slår også på fri samtale i «Snakk om uka di»; uten den er svarene regelbaserte. Appen har ingen passord, så på en offentlig side kan alle bruke AI-en: kallene er begrenset til 15 per minutt og 300 per dag (`AI_MAKS_PER_DAG`). |
| `CLOCKIFY_API_KEY` + `CLOCKIFY_KONSULENT_ID` | «Hent timer fra Clockify» under *Før timer* for den koblede konsulenten. |
| `TRIPLETEX_CONSUMER_TOKEN` + `TRIPLETEX_EMPLOYEE_TOKEN` + `TRIPLETEX_KONSULENT_ID` | Henter timer fra Tripletex, og **skriver timer ført i appen til Tripletex** for den koblede konsulenten. |
| `AS_OF_DATE` | «I dag» for beregningene. Tom = seed-dataens dato (2026-10-29). `idag` trengs for at nye timer fra integrasjonene skal telle med. |

En nøkkel tilhører én person, derfor kobles hver integrasjon til én konsulent
(`*_KONSULENT_ID`). Timer hentes og skrives bare for den konsulenten.

### Integrasjonene

- **Henting (Clockify og Tripletex):** alle avsluttede føringer fra 1. januar
  til «i dag». Fakturerbare timer blir «Fakturerbar», resten «Internt».
  Prosjekter matches på navn mot appens prosjekter; ukjente opprettes. Trygt å
  kjøre flere ganger: føringer matches på ekstern id, så det blir ingen
  duplikater, og endringer/slettinger i kilden speiles ved neste henting.
  Manuelt førte timer røres aldri. Føringer fra en integrasjon rettes i kilden.
- **Skriving til Tripletex:** når konsulenten lagrer dagen, opprettes, endres
  eller slettes de tilsvarende føringene i Tripletex. Lykkes det ikke (f.eks.
  låst eller godkjent timeliste, prosjektet finnes ikke i Tripletex), blir
  føringen liggende i appen merket **«ikke sendt»** med Tripletex sin
  begrunnelse, og kan sendes på nytt. Tripletex tillater én føring per
  prosjekt per dag, derfor kan samme prosjekt bare ligge én gang i dagsrammen.
- **Status:** Clockify er verifisert mot en ekte konto. Tripletex er testet mot
  innspilte svar (`tests/tripletex.test.ts`) og verifisert live mot Tripletex
  sitt testmiljø 13.12.2026: lagring av en dag (fakturerbart + internt), endring
  og sletting speiles til Tripletex, og henting tar inn føringer ført direkte i
  Tripletex uten duplikater. Prosjektet må finnes i Tripletex med samme navn som
  i appen (testkontoen har «HR-system»).

## Teste og bygge

```bash
npm run test      # vitest — beregningsregler (inkl. fasiteksemplene i brief.md), kapasitet,
                  # innsikt, tilgang, validering, dagsramme, datalag/synk, Clockify, Tripletex, LLM
npm run test:e2e  # Playwright — flytene med dra-og-slipp, tilgang og mobilbredde
npm run build     # produksjonsbygg
npm run lint      # eslint
```

E2E-testene bygger og starter appen selv (port 3210, egen datakatalog
`data/e2e-runtime/`). Første gang må nettleseren installeres:
`npx playwright install chromium`.

## Arkitektur i korte trekk

- **`src/lib/calendar.ts`** — virkedager, norske helligdager (påske-algoritmen) og datohjelpere i lokal tid.
- **`src/lib/calc.ts`** — faktureringsgrad, varselregel og hint-mal; testet mot fasiteksemplene.
- **`src/lib/kapasitet.ts`** — tilgjengelige timer per dag/uke, fordeling av planblokker, uplanlagt kapasitet, ufakturert tid og prognose. Rene funksjoner som også kjøres i nettleseren, slik at planleggeren regner likt med serveren.
- **`src/lib/domain.ts`** — setter sammen datalag og regler til en `UtilizationSnapshot` per konsulent; delt av konsulent- og ledervisningene. Varselregelen i desember ser på resten av desember (PRD §5).
- **`src/lib/innsikt.ts`** — faktureringsgrad per måned, sterkeste/svakeste periode og trendtekster.
- **`src/lib/tilgang.ts`**, **`api.ts`**, **`side.ts`** — roller, prosjektliste, synsfelt og tilgangssjekk på server.
- **`src/lib/validering.ts`**, **`dag.ts`** — regler for timeføring, planblokker og lagring av en hel dag.
- **`src/lib/samarbeid.ts`** — meldinger, ledige prosjekter og bli-med-forespørsler.
- **`src/lib/integrasjoner/`** — `clockify.ts`, `tripletex.ts` (klient + mapping), `konfig.ts` (hvilken konsulent hver integrasjon er koblet til) og `skriv.ts` (skriving til Tripletex). `src/lib/sync.ts` speiler hentede føringer inn i datalaget. En ny kilde (Harvest, Toggl, CSV …) legges til som en ny fil i `integrasjoner/` som gir samme `EksternFøring`-format.
- **`src/lib/store.ts`** — datalaget: JSON-filer med mellomlager per fil, eller Supabase med `DATA_BACKEND=supabase` (`src/lib/lagring/supabase.ts`, lastes ved oppstart i `src/instrumentation.ts`).
- **`src/lib/llm.ts`** — valgfri omformulering av hintet; malen brukes alltid som reserve.
- **`src/lib/samtale.ts`** — reglene bak «Snakk om uka di» (FR-27): ukeforslag, kontroll av planforslag og svar uten nøkkel. **`samtaleLlm.ts`** er den valgfrie språkmodellen, som bare foreslår; konsulenten godkjenner.

## Testdata

`npm run seed` regenererer `data/seed/*.json` med seedet RNG (reproduserbart):
30 konsulenter med timelister for hele 2026 (føringer etter «i dag» skjules
til datoen er nådd, så `AS_OF_DATE=idag` gir komplette tall), porteføljer,
planblokker fra i dag og ut november/starten av desember (med noen bevisst
tomme uker), to ledige prosjekter og et par meldinger. Alle personer og tall er
oppdiktet.
