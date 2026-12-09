# Clockify-integrasjon og forbedringer

## 2026-12-09 kl. 20:05 — HiMNg593

### Oppgave
Brukeren ba om at «alt skal forbedres» og om forslag til API-er for å hente nye timer inn i dashbordet. Brukeren godkjente denne prioriteringen: (1) oppgradere Next.js så bygget går igjen, (4) få nye timer etter seed-datoen til å telle, (5) strammere validering av timeføring og (6) sletting av føringer, samt en Clockify-integrasjon. Brukeren ga en Clockify-API-nøkkel underveis.

### Plan
- Kjørte test, lint og bygg først. Bygget feilet fordi Next.js 16.4.3 har kjente sårbarheter (`npm audit`).
- Foreslo API-er: Clockify (anbefalt, gratis og lett for sensor), Tripletex (mest realistisk, matcher seed-modellen), Harvest, Toggl og Microsoft Graph.
- Gjorde asOfDate konfigurerbar, flyttet valideringen til en egen testbar modul, la til sletting, og bygde Clockify som en adapter med synk og tester uten nettverk.
- Verifiserte mot den kjørende appen med en midlertidig datakatalog og den ekte Clockify-nøkkelen.

### Resultat
- **Avhengigheter:** next og eslint-config-next 16.4.3 → 16.5.1. `@types/node` ^20 → ^22, som løste en peer-konflikt med Vitest 5 som fantes fra før. `npm audit fix` ble kjørt, og `npm audit` gir nå 0 sårbarheter. `npm run build` fungerer igjen.
- **Datofeil (`domain.ts`):** `dagenEtterAsOf` brukte `toISOString()` (UTC). I norsk tidssone ble det dagen før, så asOfDate selv ble aldri regnet med i tilgjengelige timer. Erstattet med `leggTilDagerISO()` i `calendar.ts`, og la til test for overgangen fra sommertid.
- **asOfDate:** ny `hentAsOfDate()` i `store.ts`. `AS_OF_DATE` = tom (seed-dato 2026-10-29), `idag` eller en ISO-dato. Alle sider og ruter bruker den. `/api/meta` viser datoen som faktisk gjelder.
- **Validering (`src/lib/validering.ts`):**
  - Avviser datoer som ikke finnes (f.eks. 2026-02-31), datoer fram i tid eller i et annet år, og mer enn 24 t per dag totalt.
  - Avviser ukjente prosjekter og fakturerbare timer på et internt prosjekt.
  - Datofeltet i UI-et har min/max.
- **Sletting:** `DELETE /api/consultants/[id]/timesheet/[entryId]` og en «Slett»-knapp i historikken (ikke for Clockify-føringer). Felles `hentHistorikk()` i `domain.ts`.
- **Clockify:**
  - `src/lib/integrasjoner/clockify.ts`: klient med sidevisning og lesbare feil, og mapping der billable blir «fakturerbar», prosjekter matches på navn og ukjente prosjekter opprettes.
  - `src/lib/sync.ts` og `store.synkroniserEksterneTimeføringer()`: idempotent speiling på (kilde, eksternId), som også fanger opp endringer og slettinger i Clockify.
  - Endepunkt: `POST /api/consultants/[id]/sync/clockify`, og knappen «Hent timer fra Clockify» med kilde-kolonne i historikken.
- **Datalaget** kan pekes mot andre kataloger (`DATA_SEED_DIR`, `DATA_RUNTIME_DIR`), slik at testene ikke rører ekte data.
- **Tester:** 21 → 48, alle grønne. Nye filer: `tests/validering.test.ts`, `tests/clockify.test.ts` (mocket fetch) og `tests/store.test.ts`, pluss utvidet `tests/calendar.test.ts`. `tsc --noEmit`, lint og bygg er rene.
- **Kjøretest** med `AS_OF_DATE=idag` mot den ekte Clockify-kontoen: synken returnerte 200 med 0 føringer, fordi kontoen ikke har timer ennå. Valideringsfeilene ga 400 med riktige meldinger, ført og slettet føring fungerte, og sidene `/`, `/konsulent/k1` og `/leder/leder-1` ga 200.
- **Nøkler:** Clockify-nøkkelen ligger i `webapp/.env.local`, gitignorert og verifisert med `git check-ignore`. `.env.example` hadde aldri vært i git fordi `.env*` også ignorerte den. Lagt til `!.env.example` i `webapp/.gitignore`, og fila dokumenterer nå alle nøklene. README har fått en ny seksjon om API-nøkler og hvordan Clockify-synken fungerer.
- **Ende-til-ende mot Clockify:** etter avtale med brukeren ble det opprettet 4 føringer merket «TEST fra Claude» i Clockify (7.–9.12: 7,5 t Alpha, 4 t Beta, 3,5 t Internal ikke-fakturerbar, 6 t Alpha). `AS_OF_DATE=idag` er satt i `.env.local`. Synk på k1 (Vilde Andersen): 4 nye føringer og 2 nye prosjekter, fakturerbare timer YTD 1349,5 → 1367 (+17,5), grad 82,2 % → 83,2 %. Ny synk ga 0 nye, så duplikater unngås. Føringene vises på /konsulent/k1.
- Kodeendringene er ikke committet. Bare denne loggen er committet.

### Åpne punkter
- Med `AS_OF_DATE=idag` i desember blir «kommende måned» januar 2027. Varselregelen blander da 2026-YTD med tilgjengelige timer i 2027, og ingen har plan for 2027-01. Resultatet er varsel også for konsulenter over målet (k1: 82 % mot mål 80 %, men varsel). Vurder hvordan regelen skal håndtere årsskiftet.
- Clockify-nøkkelen hører til én person, og timene hentes inn for den konsulenten man står på. Det finnes ingen kobling mellom Clockify-bruker og konsulent ennå.
- `src/lib/llm.ts` bruker `claude-haiku-4-5-20251001`, som er en eldre modell og bør oppdateres.
