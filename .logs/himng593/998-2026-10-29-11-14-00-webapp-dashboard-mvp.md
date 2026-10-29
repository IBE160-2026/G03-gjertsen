# Webapp: konsulent- og leder-dashbord (MVP)

## 2026-10-29 kl. 11:14 — HiMNg593

### Oppgave
Brukeren ba om å utvikle et kjørbart eksempel av kjerneflyten fra product
brief'en: et leder-dashbord og et interface for konsulenter til å føre timer,
som henger sammen (samme underliggende data), med et eksempel på 30 ansatte —
og å jobbe i en loop til eksempelet var ferdig.

### Plan
- Scaffolde en Next.js 16 (App Router, TypeScript, Tailwind v4) app i
  `webapp/`, siden ingen tech stack var valgt i PRD/arkitektur ennå.
- Implementere beregningsreglene fra brief.md ("Beregningsregler") som rene,
  testede funksjoner: tilgjengelige timer (kalender + norske helligdager via
  påske-algoritme), rullerende YTD-faktureringsgrad, varselregel, hint-mal.
- Bygge et enkelt fil-basert datalag (seed → runtime-kopi) og generere
  realistisk, men fiktiv, testdata for 30 konsulenter + 1 leder med et
  seedet script.
- Koble kalender+beregning+data til ferdige "snapshots" som BÅDE
  konsulent-dashbordet og leder-dashbordet leser fra samme funksjon, slik at
  de to flytene faktisk henger sammen.
- Bygge konsulentflyten (dashbord, planlegging via valgknapper, timeføring)
  og leder-dashbordet (team-oversikt + skrivebeskyttet drill-down) som egne
  Next.js-sider/API-ruter.
- Legge til et valgfritt LLM-lag for å omformulere hintet (faller tilbake til
  regelbasert mal uten nøkkel), i tråd med "AI-rolle (presisert)" i briefen.
- Verifisere med vitest, `next build`, eslint, og visuell QA (Playwright
  screenshot) i lys/mørk modus og ved 400px bredde.

### Resultat
- Ny Next.js-app i `webapp/` (TypeScript, Tailwind v4, App Router).
- `src/lib/calendar.ts`, `calc.ts`: beregningsregler, 21 vitest-tester
  (`tests/calc.test.ts`, `tests/calendar.test.ts`) som bl.a. dekker de tre
  fasiteksemplene fra brief.md ordrett.
- `src/lib/domain.ts`: `beregnSnapshot()` — delt av begge dashbordene.
- `src/lib/store.ts`: fil-basert datalag, seed (`data/seed/`, commitet) vs.
  runtime (`data/runtime/`, gitignorert).
- `src/lib/llm.ts`: valgfri Claude-omformulering av hintet, med
  mal-fallback — testet at appen fungerer uten `ANTHROPIC_API_KEY`.
- `scripts/generate-seed.mts`: seedet generering av 30 konsulenter (ulike
  faktureringsandeler → realistisk spredning over/under mål), 11 490
  timeføringer, 30 planer for november 2026. Kjørt via Node sin innebygde
  TypeScript-støtte (`node scripts/generate-seed.mts`).
- Sider: `/` (testbruker-velger), `/konsulent/[id]` (dashbord + planlegging
  + timeføring, med historikk), `/leder/[id]` (team-oversikt med
  statusfordeling/filter), `/leder/[id]/konsulent/[konsulentId]`
  (skrivebeskyttet drill-down — demonstrerer rolleforskjellen).
- API-ruter under `src/app/api/`: `meta`, `users`, `consultants`,
  `consultants/[id]`, `consultants/[id]/timesheet` (POST), `/plan` (POST),
  `hint/rephrase` (POST).
- Fant og fikset selv, under egen QA: hint kunne foreslå mer enn en hel
  arbeidsdag ekstra/dag ved stort etterslep (urealistisk) — lagt til en
  grense i `genererHint()` som i stedet foreslår en tidshorisont i måneder;
  ny test lagt til. Fant og fikset at datatabellene ikke hadde
  `whitespace-nowrap`, så navn/kolonner kunne pakkes rart ved smal
  skjermbredde i stedet for å scrolle horisontalt (bekreftet med en
  layout-probe at scroll-containeren selv var riktig — det var bare
  tekstbryting i cellene).
- next.config.ts: slo bevisst av `cacheComponents`/`partialPrefetching`
  (Next 16-standarden) siden appen er gjennomgående dynamisk (leser/skriver
  mutable data på nesten hver side) — dokumentert i en kommentar i fila.
- Verifisert: `npm run test` (21/21 grønne), `npm run build` (alle 11 ruter
  korrekt markert dynamiske), `npm run lint` (0 feil), ingen
  konsoll-feil på noen side (sjekket med et Playwright-script), skjermbilder
  i lys/mørk modus og ved 1280px/900px/400px bredde — alt gjennomgått
  visuelt.
- README skrevet for `webapp/` (kjøreinstruksjoner, arkitektur, testdata);
  rot-`README.md` oppdatert med en pekerlinje til `webapp/`.
- Committet: `947158a` — "Legg til kjørbart eksempel: konsulent- og
  leder-dashbord (Next.js)" (48 filer).

### Åpne punkter
- `.env*` er globalt gitignorert i `webapp/.gitignore` fra create-next-app —
  det dekker `.env.local` m.fl., men dobbeltsjekk ved faktisk bruk av
  `ANTHROPIC_API_KEY` i en `.env.local` at den aldri havner i git.
- Ingen automatiserte browser-/e2e-tester (f.eks. Playwright-tester committet
  i repoet) — kun enhetstester av beregningslaget og manuell visuell QA under
  denne økten. Vurder å legge til noen e2e-tester for skjemaflytene
  (planlegging, timeføring) hvis det skal telle som "testet" i del 1 av
  mappen.
- `npm install` i `webapp/` laster ned ~360 pakker og Next/Tailwind-fonter
  (Geist) fra Google Fonts ved første `next dev`/`build` — krever
  internettilgang (ikke betalt konto), i tråd med briefens krav, men verdt å
  nevne eksplisitt hvis sensor kjører i et nettverksisolert miljø.
- De øvrige åpne punktene fra forrige økt (PRD gjenstår, avklar om LLM
  faktisk skal brukes, verifiser helligdagskalender-antakelsen) står
  fortsatt — se øvrige linjer i issues.md.
