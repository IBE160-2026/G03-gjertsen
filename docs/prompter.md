# Prompter og styring av KI

Promptene Niklas Gjertsen skrev til Claude Code under utviklingen, og hva de førte til i repoet.

**Om dokumentet**

- Promptene er hentet fra de lagrede øktene i Claude Code og gjengitt ordrett, med skrivefeil. Studentnummeret er fjernet. Klokkeslettene er norsk tid.
- Samlingen er laget i etterkant, 14.12.2026, av Claude Code. Beskrivelsene av resultatene er også skrevet av Claude Code, ut fra loggene i [`.logs/himng593/`](../.logs/himng593/) og commitene.
- Øktene fra september og oktober (product brief og første versjon av appen) er ikke bevart, og promptene derfra mangler. Arbeidet i oktober er beskrevet i logg [999](../.logs/himng593/999-2026-10-29-10-45-00-innarbeid-tilbakemelding-product-brief.md) og [998](../.logs/himng593/998-2026-10-29-11-14-00-webapp-dashboard-mvp.md). Idéarbeidet i Claude Chat er heller ikke med.
- Utelatt: korte svar som «ja», praktiske spørsmål om Git og publisering, innlimt tekst fra andre, og prompter om refleksjonsrapporten.

## 9. desember: Integrasjoner og krav

Kode: `8fd7549`. PRD: `cf9133d`. Logg: [997](../.logs/himng593/997-2026-12-09-20-05-14-clockify-integrasjon-og-forbedringer.md), [996](../.logs/himng593/996-2026-12-09-21-30-00-prd-planlegging-innsikt-integrasjoner.md), [995](../.logs/himng593/995-2026-12-09-23-30-00-implementer-prd.md).

**19:55**
> Jeg ønsker at alt skal forbedres og kom med forslag til noen apier som jeg kan bruke mot dette prosjektet for å kunne få nye timer til dashbordet

Resultat: kobling til Clockify. Claude fant og rettet samtidig en datofeil i sin egen kode fra oktober.

**20:07**
> Før noen tester for meg også ser vi om det kommer på nettsiden

Resultat: testføringer i Clockify ble hentet inn i appen.

**20:12**
> Supert men dette er funksjoner jeg tror de fleste regnskapssystemer har, jeg trenger å kunne få en bedre innsikt og at det er enklere for konsulentene å planlegge dagene, ukene, månedene, gjerne med visulle verktøy som gjør at de kan dra timene inn i bokser for å se hvor mye de kommer til å være utalisert fremover, det er også viktig at denne kan kobles opp med flere apier slik at det kan brukes som en tillegsløsning til mange regnskapssystmer

Resultat: ny retning for produktet. Den visuelle planleggeren, innsikt og et felles integrasjonslag kom inn i PRD-en (FR-4 til FR-6, FR-10, FR-11, FR-21 til FR-24).

**20:15, svar på spørsmål under PRD-arbeidet**
> Ja jeg ønsker en visull fremvisning og hvordan den har utviklet seg over tid, noen kommentarer eller vise til trender hvor man var i en god periode, kanskje den kan vise til hva du jobbet med da. 2 Coaching

Resultat: innsiktssiden (FR-10, FR-11).

**20:17, brukerreise for konsulenten**
> Hun åpner det mandag for å se hvordan uken ser ut og for å sjekke at hun er innenfor målene og for å planlegge uken. Det hun ser først er et dashboard med tidligere uker fakturert, målet hennes. Hun har en prosjektoversikt og drar inn timer som hun tror det vil bli bruk i månedsoversikten, også fyller hun inn timer brukt ved slutten av dagen.

Resultat: brukerreise UJ-1 og UJ-2, og FR-1.

**20:21**
> Hun legger det for en hel uke, men det er også mulig å planlegge  spesefikt dag for dag. Hvis det ligger under, er det en oversikt over prosjekter som er merket ledig eller som er mulig å bli med i, og at ledelse kan kontaktes. Det kan føres i tt eller i appen, målet er at brukersnittet er så bra at det er foretrukket, jeg ser for meg en interface med 7.5t hvor blokker draes for å fylle ut de 7.5t noe som gir en visuell måte å fylle ut dagen på. Det er bare tilbakeblikk, også kan det komme noen tekster eks " i mellom august og november har du fakturert 12% mer en fra januar til mars"

Resultat: planlegging per uke eller dag (FR-4), dagsrammen på 7,5 timer (FR-7), trendtekster (FR-11) og ledige prosjekter (FR-16 til FR-18).

**20:25, brukerreise for daglig leder**
> Hun åpner appen siden hun er daglig leder og er motivert til å få gode resultater, hun ser på oversikten over alle ansatte som har regnet hva snitt prestasjon skal være på og hva den er på, også peker den ut avvik både positivt og negativt. Hun ser om det er noe som ikke er utnyttet og tar kontakt med de som har ledig tid

Resultat: teamoversikt, avvik begge veier og kapasitet (FR-12 til FR-14).

**20:36**
> Porteføljeleder, så det er en leder for en prosjekttype også er det konsulenter i de prosjektene. Så er det en leder over dette igjen

Resultat: tre roller i stedet for to (FR-20).

**20:43**
> Bedre økonomiskbevisthet, høyere fg grad (poenget er egentlig at folk skal ha arbeid, for en bedre arbeidshverdag og at det er enklere å finne det), de fører det i appen

Resultat: visjonen i PRD-en. Lav faktureringsgrad behandles som et tegn på at folk mangler arbeid.

**20:47**
> nå ønsker jeg at du tar litt egene valg og oppdaterer en versjon ta flere runder med den

Resultat: Claude tok de gjenstående valgene. De er listet i PRD-en, kapittel 0.1, atskilt fra valgene Niklas tok selv.

## 9.–10. desember: Design og forbedringer

Kode: `8fd7549`. Logg: [994](../.logs/himng593/994-2026-12-10-00-30-00-nytt-design.md).

**21:32, med skjermbilde**
> Ser okei ut. men jeg tror en dottet linje hadde vært bedre også ønsker jeg et helt nytt design på hele siden.

Resultat: prikket linje for ukemålet og nytt design på hele appen. Niklas valgte stilen «Moderne SaaS» og sidemeny blant alternativene Claude la fram.

**21:43, med skjermbilde**
> Gi flere valg og mulighet til å lage et nytt prosjekt

Resultat: opprettelse av prosjekter (FR-25), forslag med handlinger (FR-26) og ukekalender.

## 13. desember: Testdata, database og publisering

Kode: `3b07fde`, `ffc8a0e`. Logg: [993](../.logs/himng593/993-2026-12-13-20-23-56-seed-hele-aaret-og-teknologidokument.md), [991](../.logs/himng593/991-2026-12-13-22-21-42-supabase-som-valgfritt-lager.md).

**20:20**
> 2: make it for whole of 2026, 3 make a similar setup as a technolgy.md for this app

Resultat: testdata for hele 2026 og et eget teknologidokument for appen.

**22:13**
> kan vi få den påå på supabase

Resultat: Claude advarte om at en full overgang var risikabel to dager før fristen. Niklas valgte Supabase som valgfritt lager, med JSON-filer som standard.

## 13.–14. desember: Egen testing og AI-chatten

**22:51, med skjermbilde**
> Når jeg trykker på faktureing kommer jeg ikke til forsiden igjen

Resultat: logoen går til forsiden, med ny test. `022e9a2`, logg [990](../.logs/himng593/990-2026-12-13-22-52-37-logo-til-forsiden.md).

**23:13**
> Okei, men jeg ønsker å begrunne at det ikke ble agentisk pga tokens kostnad.

**23:15**
> Kan vi teste å innføre en billig modell?

Resultat: hintet ble prøvd med den rimelige modellen `claude-haiku-5-5`. Logg [989](../.logs/himng593/989-2026-12-13-23-22-21-test-av-haiku-hint.md).

**23:23**
> Supert, men jeg ønsker at man skal kunne prate med hintene / at det oppfordres til det og at den kan hjelpe med å strukturere uken

Resultat: samtale om uka (FR-27). KI-en foreslår, og konsulenten godkjenner før noe lagres. `090953e`, logg [988](../.logs/himng593/988-2026-12-13-23-33-12-samtale-om-uka.md).

**23:39, med skjermbilde**
> Dette gir ikke mening, gjør det også tydliger at det kan drages. Også ønsker jeg en chat nede i høyre hjørne med AI chatten til siden.

Resultat: planleggeren viste en uke uten arbeidstid igjen som «Fullt planlagt». Feilen er rettet, det som kan dras har fått håndtak, og chatten ligger i et sidepanel. `47103b7`, logg [987](../.logs/himng593/987-2026-12-13-23-44-33-planlegger-og-chatpanel.md).

**23:58**
> Blir ikke muntlig, men kan du få ai til å funke på den offentlige siden også

Resultat: tak på antall AI-kall, og hint-ruten krever innlogging. `e5cb817`, logg [985](../.logs/himng593/985-2026-12-14-00-01-12-ai-paa-offentlig-side.md).

**14. desember 00:10, med skjermbilde**
> Dette er egentlig en urealistisk situasjon , gi heller tips om ledige prosjekter og hva som er mulig å oppnå med tiden som er fremover husk også å få med røddager og annet i kallenderen (norske røddager)

Resultat: chatten foreslo fulle dager også på julaften. Forslagene følger nå vanlig tempo, julaften holdes fri, og røde dager står i kalenderen. `e5cb817`, logg [984](../.logs/himng593/984-2026-12-14-00-18-40-realistiske-forslag-og-helligdager.md).

**00:26**
> Kan du få inn i bunnen av siden at innholdet er KI produsert, men at student: [studentnummer fjernet] står bak det.

Resultat: bunntekst på alle sider. `e5cb817`, logg [983](../.logs/himng593/983-2026-12-14-00-35-16-bunntekst-og-status.md).

## Der KI-en ble korrigert

| Hva KI-en laget | Hva som var galt | Hvem oppdaget det | Rettet i |
|---|---|---|---|
| Vanlig føring og synk av timer | Dekket ikke behovet for planlegging og innsikt | Niklas | `8fd7549` |
| Første design | Skulle lages helt på nytt | Niklas | `8fd7549` |
| Logoen i menyen | Gikk ikke til forsiden | Niklas | `022e9a2` |
| Planleggeren i helga | «Fullt planlagt» uten arbeidstid igjen | Niklas | `47103b7` |
| Ukeforslag i chatten | Fulle arbeidsdager, også på julaften | Niklas | `e5cb817` |
| Beregning av tilgjengelige timer | Dagens dato ble ikke regnet med | Claude | `8fd7549` |
| Innlogging bak proxy | Sendte brukeren til `localhost` | Claude | `ffc8a0e` |
| Hint-ruten | Tok imot fri tekst uten innlogging | Claude | `e5cb817` |
