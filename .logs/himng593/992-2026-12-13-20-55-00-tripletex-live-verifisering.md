# Tripletex live-verifisering

## 2026-12-13 kl. 20:55 — HiMNg593

### Oppgave
Brukeren delte consumer token og employee token for en Tripletex-testkonto. Målet var å koble dem til appen og verifisere FR-22 (henting) og FR-23 (skriving) live, som var siste åpne punkt.

### Plan
- Legge tokenene i `webapp/.env.local` (gitignorert), koblet til k1 som Clockify. Sjekke først at de dekoder til gyldig JSON (avskrevet fra skjermbilde).
- Opprette prosjektet «HR-system» i testselskapet, siden appen matcher prosjekter på navn og testkontoen var tom.
- Kjøre appen på port 3300 med egen datakatalog (`data/live-test-runtime`) og `AS_OF_DATE=idag`, og gå gjennom flytene via API-et som innlogget k1.

### Resultat
- Innlogging OK: sesjon for employee 11996029, selskap 93972657. Aktiviteter: Administrasjon, Ferie, Prosjektadministrasjon, Fakturerbart arbeid (fakturerbar).
- Prosjekt «HR-system» opprettet i Tripletex (id 210542710). Det er beholdt for videre demo.
- **Skriving (FR-23):** lagring av 11.12. (6 t HR-system + 1,5 t internt) → `sendt: 2`. I Tripletex ble det 6 t på HR-system/Fakturerbart arbeid og 1,5 t på Administrasjon.
- **Endring/sletting:** dagen endret til 5 t fakturerbart uten internt → Tripletex hadde nøyaktig én føring (5 t). Den gamle ble slettet og en ny opprettet, og den interne ble slettet.
- **Henting (FR-22):** en føring på 3 t lagt inn direkte i Tripletex 10.12. ble hentet inn som `kilde: tripletex` på p7 (matchet på navn). Andre henting ga `nye: 0`, og føringen appen selv hadde skrevet ble ikke duplisert.
- Opprydding: testføringene er slettet i Tripletex (0 igjen), testserveren er stoppet og `data/live-test-runtime` er slettet.
- Dokumentasjon: status i `webapp/README.md` og `architecture/technology-faktureringsassistent.md` er oppdatert, committet som `4c52b35` og pushet til `origin/main`.
- Lukker det åpne punktet om Tripletex-testkonto fra [prd-planlegging-innsikt-integrasjoner](996-2026-12-09-21-30-00-prd-planlegging-innsikt-integrasjoner.md).
- Observasjon: appens 7 andre prosjekter finnes ikke i Tripletex. Fakturerbare timer på dem blir «ikke sendt» med begrunnelse, slik det er designet (dokumentert under «veien mot produksjon»).

### Åpne punkter
Ingen.
