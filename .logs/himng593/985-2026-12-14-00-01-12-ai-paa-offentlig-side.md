# AI på den offentlige siden

## 2026-12-14 kl. 00:01 — HiMNg593

### Oppgave
AI-chatten skal også virke på den offentlige siden, som ikke har passord.

### Plan
- Begrense antall AI-kall, så ingen kan bruke opp kreditten.
- Tette hint-ruten, som tok imot fri tekst uten innlogging.

### Resultat
- Tak på 15 kall per minutt og 300 per dag (`AI_MAKS_PER_DAG`), samlet for hele siden. Over taket brukes de regelbaserte svarene.
- `/api/hint/rephrase` krever innlogging og omformulerer bare konsulentens eget hint.
- Chatten sier fra at meldinger kan bli sendt til Anthropic.
- `render.yaml` har plass til `ANTHROPIC_API_KEY`; selve nøkkelen limes inn i Render og står aldri i git.
- 138 enhetstester og 17 nettlesertester består. Taket er prøvd med ekte kall.

### Åpne punkter
- Legg `ANTHROPIC_API_KEY` inn i Render, kjør Manual Deploy og kontroller at svarene er merket «Skrevet av KI».
