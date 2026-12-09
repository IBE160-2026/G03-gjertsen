# PRD: planlegging, innsikt og integrasjoner

## 2026-12-09 kl. 21:30 — HiMNg593

### Oppgave
Niklas ville at appen skulle gå forbi vanlige regnskapssystemer. Han ønsket bedre innsikt, visuell planlegging av dager, uker og måneder (dra timer inn i bokser og se framtidig utnyttelse) og kobling mot flere API-er, slik at appen kan brukes som tilleggsløsning. Han valgte å skrive PRD-en først, fordi faglærer vurderer appen mot PRD-en, med Tripletex som neste integrasjon.

### Plan
- Fulgte prosjektets BMAD-skill `bmad-prd` (Create, coaching-modus, inngang via brukerreiser). Niklas ga reiser, roller, omfang og suksessmål.
- Lastet ned og leste Tripletex OpenAPI 2.75.24 for å få konkrete endepunkter (`/timesheet/entry`, `/timesheet/allocated`, `/employee/standardTime`, `/timesheet/companyHoliday`, sesjonstoken).
- Niklas delegerte de gjenstående valgene («ta egne valg og ta flere runder»). Det ble tre runder: (1) ta stilling og skrive om, (2) egengjennomgang mot BMAD-rubrikken, (3) mekanisk kontroll og gjennomgang av beslutningsloggen.

### Resultat
- **PRD:** `_bmad-output/planning-artifacts/prds/prd-ibe-160-ai-project-2026-12-09/prd.md` (status: final, ca. 4200 ord, engelsk som `_bmad/bmm/config.yaml` sier). Innhold:
  - 5 brukerreiser: Vilde planlegger uka, fyller dagen og ser tilbake; Line er daglig leder; Ola er porteføljeleder.
  - 24 krav (FR-1 til FR-24), hvert merket Built eller New. 17 av dem er nye.
  - 4 suksessmål og 2 motmål.
  - Tre roller: konsulent, porteføljeleder og daglig leder.
  - Timer føres i appen og skrives til Tripletex (FR-23).
- **Delegerte valg** står synlig i PRD §0.1, slik at det går an å skille Niklas sine valg fra Claudes:
  - avviksterskel 5 prosentpoeng
  - trendinnsikt er privat for konsulenten
  - kontaktregler mellom rollene
  - én koblet konsulent per integrasjon
  - årsskifteregel: i desember er kommende periode resten av desember
- **Endringer fra briefen** står i §0.2: Tripletex live, tre roller, planlegger i stedet for månedsskjema, og ny varselregel.
- **Andre filer:**
  - `addendum.md`: Tripletex- og Clockify-mapping
  - `review-rubric.md`: egengjennomgang i runde 2. Den fant en kritisk feil i definisjonen av ufakturert tid, som ville gjort alle tidligere uker røde. Rettet.
  - `.memlog.md`: 43 linjer med beslutningslogg
- PRD-filene er ikke committet. Bare denne loggen er committet.

### Åpne punkter
- 17 nye krav i PRD-en er ikke bygget: planlegger, dagsramme, innsikt, teamoversikt med avvik og kapasitetsrutenett, ledige prosjekter, meldinger, tre roller, Tripletex synk og skriving. Foreslått rekkefølge står i PRD §10.
- Tripletex trenger en testkonto (consumer- og employee-token) for å bli verifisert live. Uten den kan FR-22 og FR-23 bare testes mot innspilte svar.
- Årsskifteregelen (PRD §5 punkt 2) er bestemt, men ikke implementert i `webapp/src/lib/domain.ts`.
- Clockify-synk må begrenses til den koblede konsulenten (FR-21, endring fra dagens oppførsel).
