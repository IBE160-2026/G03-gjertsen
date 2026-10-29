---
title: Autonomous Consultant Invoicing & Planning Assistant
status: draft
created: 2026-09-13
updated: 2026-10-29
---

# Product Brief: Autonomous Consultant Invoicing & Planning Assistant

> **Revisjon 2026-10-29:** Oppdatert etter tilbakemelding fra faglærer i IBE160 (2026-10-06, se `tilbakemelding-product-brief.md` i samme mappe). De tre endringene som var påkrevd er innarbeidet: (1) hva "AI-agenten" faktisk er er avklart under **The Solution** og **AI-rolle (presisert)**, (2) beregningsreglene for tempo/varsel er skrevet ned med fasiteksempler i **Beregningsregler**, og (3) leder-rollen/innlogging er avgrenset under **Who This Serves** og **Scope**.

## Executive Summary

Consultants working in agile teams are measured on a simple number — how much of their working time is billable — but keeping that number healthy requires constant, tedious bookkeeping: checking hours logged, remembering invoicing targets, and guessing whether next month's project mix will actually hit the mark. Today this is manual, reactive work, usually noticed only when a shortfall has already happened.

This project is a **per-consultant assistant** that watches a consultant's invoicing rate against their target (a yearly goal, 80% by default, individually overridable), keeps itself current with minimal input from the user, and proactively warns when the upcoming month looks like it will fall short. Rather than making consultants type status reports, it asks short, selectable-option questions about what they expect to work on next, and turns that into concrete hints for closing the gap. Leaders get the same picture rolled up across their team.

The idea comes directly from the author's own consulting experience, and is scoped for this course as a trial: the agent logic, dashboards, and planning experience are built first against simulated data standing in for the real system, with Tripletex (a Norwegian accounting/invoicing platform with a documented, freely accessible API) as the intended real data source for a later phase.

## The Problem

Consultants who bill by the hour are typically held to a utilization target (e.g. 80% of working hours invoiced). In practice:

- The number is checked **after the fact**, usually at month-end, when it's too late to act on a shortfall.
- Because the target is a **yearly** average, a slow week doesn't feel urgent in the moment — until several slow weeks compound and the deficit becomes hard to recover.
- Planning what to work on next is disconnected from the target: consultants pick up work based on what's available or asked of them, not on what would actually close their invoicing gap.
- Existing time-tracking/invoicing tools (like Tripletex) record what already happened; they don't tell you what to do next.
- Manually reviewing this — logging in, checking hours, doing the math, deciding what to prioritize — is tedious enough that it mostly doesn't happen until a leader asks about it.

The cost is twofold: consultants lose income-relevant billable time they can't recover, and leaders discover utilization problems late, across a whole team at once, instead of catching them early per person.

## The Solution

A per-consultant assistant that:

1. **Tracks continuously**, not just at reporting time — keeping itself up to date on hours logged versus the consultant's yearly invoicing target. In v1 this means the numbers are recalculated whenever the dashboard is opened; no background job is required.
2. **Notices proactively**: if the trajectory suggests an upcoming month won't hit the target, it raises a notice before the month happens, not after.
3. **Asks, rather than demands typing**: instead of a form to fill out, it asks the consultant what they expect to work on in the near future using selectable options (e.g. client/project, expected hours per day across a standard Mon–Fri, 7.5h/day baseline).
4. **Turns that into hints**: given the declared upcoming plan, it tells the consultant where there's room to add billable work to reach their target — a lightweight planning nudge, not a rigid schedule. Example hint: *"Du ligger 42 timer bak årsmålet. Hvis du legger 1 ekstra fakturerbar time/dag på Prosjekt X i november, tar du igjen etterslepet før jul."*
5. **Rolls up for leaders**: a team-level dashboard gives leaders the same forward-looking picture across all their consultants, without needing to ask each one individually.

### AI-rolle (presisert)

Faglærers tilbakemelding påpekte at alt beskrevet ovenfor (beregne tempo, varsle om underskudd, foreslå hvor det er rom for mer fakturerbar tid) kan løses med vanlige regler og beregninger — det er ikke nødvendigvis en "autonomous AI agent" i betydningen en språkmodell som resonnerer fritt. Dette avklares nå slik:

- **Kjernelogikken (tempo, varsel, hint-forslag) er regelbasert i v1.** Beregningene i avsnittet **Beregningsregler** under er deterministiske og testbare — ingen språkmodell er nødvendig for at de skal være riktige.
- **En språkmodell (LLM) brukes kun til å formulere hintet i naturlig språk** — ta de regelbaserte tallene (f.eks. "42 timer bak, 1 time/dag ekstra på Prosjekt X i november") og skrive dem om til en vennlig, lesbar setning som i eksempelet over.
- **Reserveløsning:** Hvis LLM-kallet ikke er tilgjengelig (ingen nøkkel, API-feil, eller for å kjøre uten kostnad for sensor), faller appen tilbake til en ferdig malsetning bygget av de samme tallene, uten at funksjonaliteten forsvinner. Dette gjør appen kjørbar for sensor uten egne nøkler eller kontoer, og gjør kjernelogikken testbar uavhengig av LLM-en.
- Ordet "agent" i tittelen betegner altså en **per-konsulent instans av regelbasert overvåkingslogikk** (hver konsulent har sin egen beregning mot sitt eget mål), ikke en fritt resonnerende AI-agent.

## Who This Serves

**Consultants (primary user, and the AI's direct owner)**
Each consultant has their own personal dashboard and their own instance of the agent, tuned to their own target. They want to know, with almost no effort on their part, whether they're on track — and if not, what to do about it. Success for them looks like: fewer surprises at month-end, less manual checking, and a target that feels achievable because they were nudged early.

**Leaders / team leads (secondary user)**
Leaders need visibility across the whole team without chasing individuals for status. Their dashboard aggregates the same forward-looking signal per consultant into a team view, so at-risk utilization surfaces on its own.

**Leder-rollen avgrenset (etter tilbakemelding):** Et leder-dashbord innebærer to roller med ulik tilgang (konsulenten ser kun sine egne tall, lederen ser hele teamet). For v1 trengs ikke ekte brukerhåndtering (registrering, passord-reset, osv.) — det holder med en enkel innlogging via **to–tre faste testbrukere** (f.eks. én konsulent-testbruker og én leder-testbruker) valgt fra en liste ved oppstart, uten ekte autentiseringstjeneste. Dette er nok til å demonstrere tilgangsstyringen for sensor uten å bygge en separat brukerhåndteringsmodul. Konsulentens flyt (dashbord, planlegging, varsel, hint) bygges og stabiliseres først; leder-dashbordet kommer som eget, senere steg.

## Success Criteria

- A consultant can see, at a glance, whether they're on pace for their yearly invoicing target — without manually calculating anything. "At a glance" betyr konkret: dashbordet viser farget status (på mål / under mål) og et tallfestet etterslep/overskudd i timer, beregnet som i **Beregningsregler** under.
- The agent surfaces a below-target warning **before** the shortfall month arrives, not after, basert på regelen i **Beregningsregler → Varselregel**.
- Declaring upcoming work takes selectable-option interaction, not free-text data entry.
- The system correctly computes a rolling/yearly utilization pace (not a naive weekly average) against each consultant's own target (default 80%, overridable), etter formelen i **Beregningsregler**, verifisert mot de tre fasiteksemplene der.
- Leaders can see team-wide forward-looking utilization risk from a single dashboard, nådd via valg av testbruker (se **Who This Serves**), ikke ekte innlogging.
- [ASSUMPTION] Course deliverable success = a working end-to-end trial (simulated data → dashboard → proactive hint) demonstrable live, since real Tripletex integration is out of scope for this phase.

## Beregningsregler (tempo, varsel og hint)

> Lagt til etter tilbakemelding fra faglærer: suksesskriteriene krever en nedskrevet, testbar regel for hvordan faktureringsgrad og tempo beregnes — uten dette kan ikke enhetstester skrives, og det er ikke mulig å vurdere om koden regner riktig.

**Tilgjengelige timer per periode:**
- Standard arbeidsdag = 7,5 timer.
- Tilgjengelige timer for en periode = 7,5 t × antall virkedager (mandag–fredag) i perioden, minus norske helligdager, minus registrerte feriedager/annet godkjent fravær for den konsulenten i perioden.
- Årlig tilgjengelige timer = summen av tilgjengelige timer for alle måneder i kalenderåret.
- [ASSUMPTION] Norsk helligdagskalender og standard ferieuttak (f.eks. 25 virkedager/år) hentes fra en enkel, hardkodet/konfigurerbar kalendertabell i simulerte data — ikke en ekte HR-kilde i v1.

**Fakturerbare timer:**
- Timer logget på en post med type "fakturerbar" (knyttet til et kunde/prosjekt som skal faktureres), i motsetning til internt arbeid, administrasjon, sykdom eller ferie.

**Faktureringsgrad (utilization rate), rullerende år-til-dato:**

```
Faktureringsgrad (YTD) = (sum fakturerbare timer hittil i år) / (sum tilgjengelige timer hittil i år) × 100 %
```

Dette er **rullerende årstall**, ikke et snitt av enkeltmåneder — en svak måned kan altså hentes inn igjen av en sterk måned senere, og en sterk start gir slingringsmonn senere. Det er dette som skiller regelen fra en "naiv ukentlig gjennomsnitt".

**Varselregel (proaktivt varsel før en måned faller under mål):**

1. Beregn `timer_som_trengs_for_å_være_på_mål = mål% × tilgjengelige timer YTD (inkl. kommende måned)`.
2. Beregn `projisert_fakturerbare_timer = fakturerbare timer YTD + konsulentens deklarerte planlagte fakturerbare timer for kommende måned` (fra valgknapp-flyten).
3. Hvis `projisert_fakturerbare_timer < timer_som_trengs_for_å_være_på_mål`, utløses et varsel **før** den kommende måneden er omme (f.eks. ved inngangen til måneden, når planen deklareres) — ikke etter.
4. Hint-forslaget (se **The Solution**, punkt 4) tar differansen `timer_som_trengs_for_å_være_på_mål − projisert_fakturerbare_timer` og foreslår hvor mange ekstra fakturerbare timer per dag/uke som dekker den, fordelt på gjenstående virkedager i perioden.

**Fasiteksempler (brukes som testtilfeller):**

| # | Situasjon | Beregning | Resultat |
|---|---|---|---|
| 1 | Konsulent med 80 % mål, 1 650 tilgjengelige timer og 1 400 fakturerte timer hittil per utgangen av oktober. | 1 400 / 1 650 | **84,8 %** — over mål. Ingen varsel. |
| 2 | Samme konsulent, men kun 1 200 fakturerte timer hittil av 1 650 tilgjengelige, og november har 160 tilgjengelige timer hvor konsulenten deklarerer 80 fakturerbare timer (halv kapasitet, resten internt/ferie). | Timer som trengs = 80 % × (1 650 + 160) = 1 448. Projisert = 1 200 + 80 = 1 280. 1 280 < 1 448. | **Varsel utløses** før november er omme — projisert etterslep = 168 timer. Hint: øk deklarert fakturerbar tid i november med ca. 168/∑gjenstående virkedager timer/dag. |
| 3 | Konsulent nøyaktig på mål: 1 320 fakturerte av 1 650 tilgjengelige timer. | 1 320 / 1 650 | **80,0 %** — nøyaktig på mål. Grensetilfelle: regnes som "på mål", ikke "under mål" (strengt mindre enn, ikke mindre enn eller lik, i varselregelen). |

Disse tre eksemplene dekker: klart over mål (ingen varsel), under mål med utløst varsel og konkret hint-tall, og grensetilfellet nøyaktig på mål — og kan brukes direkte som enhetstester for tempo- og varselberegningen.

## Scope

**In scope for this trial (Phase 1):**
- Consultant's core flow first, built and stabilized before the leader dashboard: dashboard showing current pace, selectable-option planning, proactive warning, and hint.
- Per-consultant dashboard showing current pace toward yearly invoicing target, using the formulas in **Beregningsregler**.
- Simple login via **two–three fixed test users** (one consultant, one leader) chosen from a list — no real authentication service in v1 (see **Who This Serves**).
- Per-leader dashboard aggregating team members' pace, built as a second step after the consultant flow works.
- Selectable-option flow for a consultant to declare expected upcoming work (client/project, expected hours per day).
- Hint-generation logic: given declared upcoming work + current pace, suggest where there's room to reach the target. Rule-based calculation (see **AI-rolle (presisert)**); an LLM, if used, only rephrases the resulting hint text, with a template fallback.
- Proactive under-target notice for an upcoming month, triggered by the rule in **Beregningsregler → Varselregel**.
- Configurable per-consultant target, defaulting to 80% org-wide.
- Data layer built against **simulated/sample data** shaped like Tripletex's model (timesheets, projects, employees), so it can be swapped for the real API later without a redesign.
- **Decision (was assumption): notification channel is in-app only** for the trial — no email/Slack integration.
- **Decision: where test data and secrets live.** Simulated/seed data lives in a dedicated data/seed folder in the repo (version-controlled, fictional values only — see **Sikkerhet og personvern** below). Any API key (e.g. for an optional LLM call) goes in a local `.env` file, excluded from Git via `.gitignore`; the app must run with that key absent, falling back to the rule-based template hint.

**Sikkerhet og personvern:** Timeføring og faktureringsgrad per konsulent er personopplysninger om arbeidsprestasjon. Repoet skal kun inneholde fiktive/simulerte personer og tall — aldri ekte ansattdata.

**Explicitly out of scope for this trial:**
- Live connection to the real Tripletex API (confirmed feasible for later — see Feasibility Note below — but not built now).
- Multi-tenant support for multiple companies (Tripletex's commercial-partner approval path is irrelevant at this stage).
- Real user management/authentication (registration, password reset, roles stored in a real identity provider) — v1 uses fixed test users only, see above.
- Email/Slack notifications — in-app only, per the decision above.
- Any billing/invoice-generation functionality itself — this project only observes and advises, it does not create invoices.

**Feasibility note (Phase 2 / future):** Tripletex publishes a documented REST API (API 2.0) with a free, self-serve test sandbox and no partner-approval requirement for single-company use — only multi-tenant commercial integrations need the longer approval path. This means the real integration this project is ultimately aimed at is realistically achievable without institutional or paid access. An existing open-source project (tripletex-mcp) already demonstrates exposing Tripletex timesheet/project/invoice data to AI assistants, and is worth reviewing as reference architecture when Phase 2 begins.

## What Makes This Different

Time-tracking and invoicing tools (Tripletex included) are systems of record: they tell you what already happened. This project is a layer on top that is forward-looking and low-friction — it asks instead of demanding entry, and it warns before the number is already bad rather than reporting it after. The per-consultant (rather than one shared org-level) agent design means the advice is personal to that consultant's own target and situation, not a generic team-wide report.

## Vision

If this proves out, the natural next step is the live Tripletex connection (technically de-risked already), turning the trial into a tool a real consulting team could use day to day. Beyond that, the same pattern — proactively asking a person what they expect to do, and turning it into a nudge toward a target — could extend past invoicing into broader capacity and workload planning for agile teams generally.
