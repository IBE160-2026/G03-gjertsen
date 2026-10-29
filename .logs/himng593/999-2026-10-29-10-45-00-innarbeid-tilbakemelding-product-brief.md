# Innarbeid tilbakemelding product brief

## 2026-10-29 kl. 10:45 — HiMNg593

### Oppgave
Brukeren ba om å ta tilbakemeldingen fra faglærer (`tilbakemelding-product-brief.md`, 2026-10-06) inn i `brief.md`, slik faglærer anbefalte i «Neste steg for gruppen».

### Plan
- Les gjeldende `brief.md` og `tilbakemelding-product-brief.md` i sin helhet.
- Innarbeid de tre påkrevde endringene direkte i briefen:
  1. Avklar hva «AI-agenten» er (regelbasert kjerne vs. LLM).
  2. Skriv ned beregningsregler for tilgjengelige timer, faktureringsgrad og varsel, med fasiteksempler.
  3. Avgrens leder-rollen/innlogging.
- Løs også de mindre åpne punktene fra tilbakemeldingen: beslutt varslingskanal (in-app) og hvor testdata/hemmeligheter skal ligge.
- Commit endringen i briefen med norsk committekst.

### Resultat
- Oppdatert `_bmad-output/planning-artifacts/briefs/brief-ibe-160-ai-project-2026-09-13/brief.md`:
  - Ny seksjon **AI-rolle (presisert)**: kjernelogikk (tempo, varsel, hint) er regelbasert i v1; en LLM brukes kun til å formulere hintet i naturlig språk, med malsetning som reserveløsning.
  - Ny seksjon **Beregningsregler (tempo, varsel og hint)**: formel for tilgjengelige timer, fakturerbare timer, rullerende YTD-faktureringsgrad og varselregel, pluss tre fasiteksempler (over mål, under mål med utløst varsel, nøyaktig på mål) som enhetstester kan bygges på.
  - **Who This Serves**/**Scope**: leder-rollen avgrenset til enkel innlogging med 2–3 faste testbrukere (ingen ekte autentisering i v1); konsulentflyten bygges og stabiliseres først.
  - **Scope**: besluttet varslingskanal = in-app (var antakelse), og besluttet plassering av testdata (`data/seed` i repo) og hemmeligheter (`.env`, utenfor Git, med fallback uten LLM-nøkkel).
  - Lagt til en revisjonsnotis i toppen av dokumentet som peker til tilbakemeldingsfila.
  - `updated:`-dato i frontmatter satt til 2026-10-29.
- Committet: `ab9c7ad` — «Innarbeid tilbakemelding fra faglærer i product brief».

### Åpne punkter
- PRD er ikke skrevet ennå — faglærers neste-steg nr. 3 («Lag PRD med konsulentens kjerneflyt først») gjenstår.
- Beslutningen om LLM brukes eller ikke (og evt. hvilken modell/nøkkelhåndtering) er beskrevet som mulighet i briefen, men selve valget er ikke tatt av gruppen — bør avklares før PRD/arkitektur.
- `[ASSUMPTION]`-punktet om norsk helligdagskalender/standard ferieuttak i Beregningsregler er ikke verifisert mot en ekte kilde — holder som forenkling for v1, men bør sjekkes når datalaget bygges.
