# Faktureringsassistent — webapp

Kjørbart eksempel på konsulentens og lederens flyt fra product brief'en, med
**simulert testdata for 30 konsulenter + 1 leder**. Se
`_bmad-output/planning-artifacts/briefs/brief-ibe-160-ai-project-2026-09-13/brief.md`
for kravene denne appen implementerer (spesielt seksjonen "Beregningsregler").

## Kjøre lokalt

Krever Node.js 20.9+ (testet med Node 26). Ingen nøkler eller betalte kontoer
er nødvendig.

```bash
npm install
npm run dev
```

Åpne <http://localhost:3000>. Startsiden er en enkel testbruker-velger (ingen
passord) — velg en av de 30 konsulentene for å se konsulentflyten, eller
lederen for team-oversikten.

Første gang appen kjører kopieres seed-dataen fra `data/seed/` (versjonskontrollert)
til `data/runtime/` (gitignorert) — det er `data/runtime/` appen faktisk leser og
skriver til, slik at en demo-sesjon aldri gjør git-treet skittent. Slett
`data/runtime/` for å starte helt på nytt fra seed-dataen.

## Teste og bygge

```bash
npm run test    # vitest — beregningsreglene, inkl. fasiteksemplene fra brief.md
npm run build   # produksjonsbygg (Turbopack)
npm run lint    # eslint
```

## Arkitektur i korte trekk

- **`src/lib/calendar.ts`** — virkedager, norske helligdager (beregnet med
  påske-algoritmen, ikke hardkodet) og tilgjengelige timer.
- **`src/lib/calc.ts`** — faktureringsgrad, varselregel og hint-mal. Rent
  regelbasert og testet direkte mot fasiteksemplene i brief.md
  (`tests/calc.test.ts`).
- **`src/lib/domain.ts`** — kobler kalender + beregning + datalag til en
  ferdig `UtilizationSnapshot` per konsulent. Både konsulent-dashbordet og
  leder-dashbordet bruker denne samme funksjonen, så de to flytene alltid
  viser samme tall.
- **`src/lib/store.ts`** — enkelt fil-basert datalag (JSON). Seed-data er
  formet som Tripletex-modellen (konsulenter, prosjekter, timeføringer), slik
  at laget kan byttes til en ekte database/API senere uten å endre UI eller
  beregningslaget.
- **`src/lib/llm.ts`** — valgfritt lag som omformulerer hint-teksten med en
  språkmodell. Uten `ANTHROPIC_API_KEY` (se `.env.example`) brukes den
  regelbaserte malen uendret — appen krever aldri en nøkkel for å fungere.
- **`src/app/konsulent/[id]/`** — konsulentens dashbord: status, tempo, hint,
  planlegging (valgknapper, ikke fritekst) og et interface for å føre timer.
- **`src/app/leder/[id]/`** — leder-dashbordet: team-oversikt med
  statusfordeling og filter, samt en skrivebeskyttet drill-down per konsulent
  (`src/app/leder/[id]/konsulent/[konsulentId]/`) — lederen kan se, men ikke
  føre timer eller planlegge for en konsulent.

## Testdata

`npm run seed` (kjører `scripts/generate-seed.mts` med Node sin innebygde
TypeScript-støtte) regenererer `data/seed/*.json`: 30 konsulenter med
realistiske, men fiktive, navn og timelister for 2026 fram til 29. oktober,
pluss en deklarert plan for november. Seedet RNG gjør output reproduserbart.
Alle personer og tall er oppdiktet.
