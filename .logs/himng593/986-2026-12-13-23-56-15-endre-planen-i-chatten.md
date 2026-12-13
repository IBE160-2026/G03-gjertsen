# Endre planen i chatten

## 2026-12-13 kl. 23:56 — HiMNg593

### Oppgave
«Kan du endre til 2t hver dag» ga svaret «Jeg finner ingen ledig tid å fylle i uke 7».

### Plan
- Rette tolkningen av ukenummer i de regelbaserte svarene.
- La både reglene og språkmodellen foreslå en ny plan for en uke som alt er planlagt.

### Resultat
- Feilen: «br**uke 7**,5t» ble lest som uke 7. I tillegg kunne samtalen bare fylle ledig tid.
- Samtalen kan nå endre timer per dag, bytte prosjekt på en dag, fjerne en dag og tømme uka. Den nye planen erstatter den gamle først ved godkjenning, og avvises hvis uka er endret i mellomtiden.
- Feltet under svaret sier fra når AI er slått på, men ikke svarte.
- 136 enhetstester og 17 nettlesertester består. Samme samtale er prøvd med Haiku og med bare reglene.

### Åpne punkter
Ingen.
