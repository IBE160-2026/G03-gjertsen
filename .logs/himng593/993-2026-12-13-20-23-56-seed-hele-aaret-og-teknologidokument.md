# Seed for hele året og teknologidokument

## 2026-12-13 kl. 20:24 — HiMNg593

### Oppgave
Lukke to åpne punkter: (2) seed-dataen sluttet 29.10.2026, så med `AS_OF_DATE=idag` manglet timer, og det skal nå lages data for hele 2026. (3) Lage et teknologidokument for appen etter samme oppsett som `architecture/technology.md` («Website V2»).

### Plan
- Utvide `generate-seed.mts` med timeføringer fra 30.10. til 31.12. med en egen RNG, slik at all data fram til 29.10. (og dermed demoen og testene) blir identisk.
- La datalaget skjule føringer etter «i dag», så fremtidige seed-føringer ikke forstyrrer ukeoversikt og prognose.
- Skrive et teknologidokument med samme kapittelstruktur som Website V2-dokumentet, basert på koden.

### Resultat
- `webapp/scripts/generate-seed.mts`: timeføringer for resten av året (resterende ferie lagt i romjula, i tillegg 0–2 sykedager). 11 490 → 13 897 føringer, siste dato 2026-12-31. Føringene til og med 29.10. er verifisert byte-identiske med før. `SKJEMA_VERSJON` er 3, så en gammel `data/runtime/` flyttes automatisk til en backup og erstattes.
- `webapp/src/lib/store.ts`: `hentTimeføringer()` filtrerer bort føringer etter `hentAsOfDate()`.
- `webapp/tests/store.test.ts`: én test justert (føring 15.11. med «i dag» 29.10.), og en ny test for skjulingen.
- `webapp/.gitignore`: `/data/e2e-runtime-backup-*/`.
- Nytt dokument: `_bmad-output/planning-artifacts/architecture/technology-faktureringsassistent.md` (hva systemet er, runtime-arkitektur, server/domenelag, frontend, drift, miljøvariabler, kontoer, sjekkliste/veien mot produksjon). Lenket fra rot-README. `webapp/README.md` er oppdatert om testdataen.
- Verifisert: `tsc --noEmit` er ren, Vitest 109/109 og Playwright 12/12.
- Lukker åpent punkt fra [implementer-prd](995-2026-12-09-23-30-00-implementer-prd.md) (seed-dato) og fra [nytt-design](994-2026-12-10-00-30-00-nytt-design.md) (teknologidokument for appen er laget; Website V2-fila er beholdt urørt).
- Committet som `3b07fde` («Seed for hele 2026 og teknologidokument for appen») og pushet til `origin/main` etter ønske fra brukeren.

### Åpne punkter
Ingen.
