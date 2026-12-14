# G03 — Ng

Gruppeprosjekt i **IBE160 Programmering med KI** ved Høgskolen i Molde, høsten 2026 (15 studiepoeng).

**Faktureringsassistent** hjelper konsulenter med å se hvor de ligger an mot faktureringsmålet, planlegge ukene og føre timer. Ledere ser avvik og ledig kapasitet, og kan få folk over på prosjekter som trenger dem. Appen er et tillegg til systemer som Clockify og Tripletex, og kjører på oppdiktede testdata.

Prøv den på <https://g03-gjertsen.onrender.com/>. Den første siden kan bruke litt tid på å laste.

Nettsiden fungerer også på mobil, men å dra timer er ikke optimalt der per nå.

![Konsulentens oversikt med faktureringsgrad, timer per uke og forslag](docs/skjermbilder/oversikt.png)

## Kom i gang

Krever [Node.js](https://nodejs.org/) 20.9 eller nyere. Ingen nøkler, kontoer eller database trengs.

```bash
git clone https://github.com/IBE160-2026/G03-gjertsen.git
cd G03-gjertsen/webapp
npm install
npm run dev
```

Åpne <http://localhost:3000> og velg en testbruker. Det er ingen passord.

| Prøv som | Rolle |
|---|---|
| Vilde Andersen | Konsulent |
| Ola Berg | Porteføljeleder |
| Line Haugen | Daglig leder |

Testene kjøres fra `webapp/`:

```bash
npm run test                     # enhetstester
npx playwright install chromium  # bare første gang
npm run test:e2e                 # nettlesertester
```

AI-svar, Clockify, Tripletex og Supabase er valgfritt. Nøklene er forklart i [`webapp/.env.example`](webapp/.env.example), og resten av oppsettet i [`webapp/README.md`](webapp/README.md).

## Skjermbilder

| Planlegger | Teamoversikt for ledere |
|---|---|
| ![Ukekalender der prosjekter dras inn på dager](docs/skjermbilder/planlegger.png) | ![Tabell over konsulenter med avvik fra målet](docs/skjermbilder/teamoversikt.png) |

## Innhold

- [`webapp/`](webapp/) — applikasjonen (Next.js og TypeScript), testdata og tester.
- [`docs/prompter.md`](docs/prompter.md) — promptene som styrte utviklingen, koblet til krav, logger og commits.
- [`docs/sporbarhet.md`](docs/sporbarhet.md) — hvert krav i PRD-en koblet til kode, tester og commits.
- [`.logs/himng593/`](.logs/himng593/) — logg fra hver arbeidsøkt med KI, og [åpne punkter](.logs/himng593/issues.md).
- [`_bmad-output/planning-artifacts/briefs/`](_bmad-output/planning-artifacts/briefs/) — product brief og tilbakemelding fra faglærer.
- [`_bmad-output/planning-artifacts/prds/`](_bmad-output/planning-artifacts/prds/) — PRD (kravene appen vurderes mot), med beslutningslogg og egenvurdering.
- [`_bmad-output/planning-artifacts/architecture/technology-faktureringsassistent.md`](_bmad-output/planning-artifacts/architecture/technology-faktureringsassistent.md) — arkitektur, teknologi og nøkler for appen.
- `_bmad/` og `.claude/` — BMAD-verktøyet og ferdighetene Claude Code brukte.

## Medlemmer

- Niklas Gjertsen
