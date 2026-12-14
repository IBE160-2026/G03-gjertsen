# Sporbarhet: fra krav til kode og tester

Tabellen kobler kravene i [PRD-en](../_bmad-output/planning-artifacts/prds/prd-ibe-160-ai-project-2026-12-09/prd.md) til koden, testene og commitene der de ble bygget.

Den er laget i etterkant, 14.12.2026, av Claude Code ut fra koden og Git-historikken. Prosjektet har ikke egne epics og stories. Appen ble bygget direkte fra PRD-en, og rekkefølgen står i PRD-ens kapittel 10. Promptene bak kravene ligger i [`prompter.md`](prompter.md).

- Stier er relative til `webapp/src/`, og tester til `webapp/tests/`. «E2E» er nettlesertestene i `webapp/tests-e2e/flyter.spec.ts`.
- «Ingen egen test» betyr at kravet ikke har en automatisk test som dekker det direkte.

| Krav | Kode | Tester | Commit |
|---|---|---|---|
| FR-1 Timer per uke mot mål | `components/UkeHistorikk.tsx`, `lib/kapasitet.ts` | `kapasitet.test.ts`, E2E (oversikten) | `8fd7549` |
| FR-2 Status, varsel og hint | `lib/calc.ts`, `lib/domain.ts` | `calc.test.ts` (fasiteksemplene i briefen), `kapasitet.test.ts` | `764185c`, `8fd7549`, `090953e` |
| FR-3 Meldinger på oversikten | `components/MeldingKlient.tsx`, `app/api/meldinger/les/` | Ingen egen test | `8fd7549` |
| FR-4 Planlegge per uke eller dag | `app/konsulent/[id]/planlegg/Planlegger.tsx`, `lib/validering.ts` | `dag.test.ts`, `kapasitet.test.ts`, E2E (UJ-1) | `8fd7549`, `47103b7` |
| FR-5 Prognose mens man planlegger | `planlegg/Planlegger.tsx`, `lib/kapasitet.ts` | `kapasitet.test.ts` | `8fd7549` |
| FR-6 Ledig tid i rødt | `planlegg/Planlegger.tsx`, `lib/kapasitet.ts` | `kapasitet.test.ts`, E2E (månedsvisningen) | `8fd7549` |
| FR-7 Fylle dagen med blokker | `app/konsulent/[id]/dag/DagRamme.tsx`, `lib/dag.ts` | `dag.test.ts`, E2E (UJ-2) | `8fd7549` |
| FR-8 Føringer fra integrasjoner er låst | `lib/dag.ts`, `dag/DagRamme.tsx` | `dag.test.ts` | `8fd7549` |
| FR-9 Slette egen føring | `app/api/consultants/[id]/timesheet/[entryId]/` | `store.test.ts` | `8fd7549` |
| FR-10 Faktureringsgrad per måned | `lib/innsikt.ts`, `components/Tidslinje.tsx` | `innsikt.test.ts` | `8fd7549` |
| FR-11 Trender | `lib/innsikt.ts` | `innsikt.test.ts` | `8fd7549` |
| FR-12 Forventet mot faktisk | `app/leder/[id]/LederDashboard.tsx`, `lib/domain.ts` | `calc.test.ts` (beregningen) | `764185c`, `8fd7549` |
| FR-13 Avvik begge veier | `app/leder/[id]/LederDashboard.tsx` | Ingen egen test | `8fd7549` |
| FR-14 Kapasitet per konsulent og uke | `app/leder/[id]/kapasitet/page.tsx`, `lib/kapasitet.ts` | `kapasitet.test.ts` (beregningen) | `8fd7549` |
| FR-15 Ledere kan bare se | `app/leder/[id]/konsulent/[konsulentId]/page.tsx`, `lib/api.ts` | Ingen egen test | `764185c`, `8fd7549` |
| FR-16 Merke prosjekt som ledig | `app/api/prosjekter/[pid]/apen/`, `lib/samarbeid.ts` | Ingen egen test | `8fd7549` |
| FR-17 Se ledige prosjekter | `app/konsulent/[id]/prosjekter/page.tsx` | E2E (UJ-5) | `8fd7549` |
| FR-18 Be om å bli med | `lib/samarbeid.ts`, `app/api/prosjekter/[pid]/bli-med/` | `tilgang.test.ts`, E2E (UJ-5) | `8fd7549` |
| FR-19 Sende og svare på meldinger | `app/api/meldinger/route.ts`, `lib/tilgang.ts` | `tilgang.test.ts` (hvem som kan skrive til hvem) | `8fd7549` |
| FR-20 Tre roller | `app/page.tsx`, `lib/tilgang.ts`, `lib/side.ts`, `lib/api.ts` | `tilgang.test.ts`, E2E (tilgang) | `764185c`, `8fd7549` |
| FR-21 Henting fra Clockify | `lib/integrasjoner/clockify.ts`, `lib/sync.ts` | `clockify.test.ts`, `store.test.ts`, prøvd mot ekte konto | `8fd7549` |
| FR-22 Henting fra Tripletex | `lib/integrasjoner/tripletex.ts`, `lib/sync.ts` | `tripletex.test.ts`, prøvd mot testmiljøet 13.12 | `8fd7549` |
| FR-23 Skriving til Tripletex | `lib/integrasjoner/skriv.ts` | `tripletex.test.ts` (klienten), prøvd mot testmiljøet 13.12 | `8fd7549` |
| FR-24 Integrasjoner er valgfrie | `lib/llm.ts`, `lib/integrasjoner/konfig.ts`, `webapp/.env.example` | `llm.test.ts`, `clockify.test.ts` (uten nøkkel) | `764185c`, `8fd7549` |
| FR-25 Opprette prosjekt | `lib/prosjekter.ts`, `components/NyttProsjekt.tsx` | `prosjekter.test.ts`, E2E | `8fd7549` |
| FR-26 Forslag med handlinger | `lib/handlinger.ts`, `components/Forslag.tsx` | `handlinger.test.ts`, E2E | `8fd7549` |
| FR-27 Samtale om uka | `lib/samtale.ts`, `lib/samtaleLlm.ts`, `components/HintSamtale.tsx` | `samtale.test.ts`, `aiKlient.test.ts`, E2E | `090953e`, `47103b7`, `ae23332`, `e5cb817` |
