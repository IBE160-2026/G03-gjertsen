---
title: Faktureringsassistent — Planning, Insight and Integrations
status: final
created: 2026-12-09
updated: 2026-12-14
---

# PRD: Faktureringsassistent

## 0. Document Purpose

This PRD defines version 1 of Faktureringsassistent, the IBE160 group project (G03), delivered 15 December 2026. The course lecturer assesses the application against it.

It builds on the product brief (`../../briefs/brief-ibe-160-ai-project-2026-09-13/brief.md`). The brief's **Beregningsregler** — available hours, utilization rate, warning rule, hint and the three worked examples — remain the authoritative calculation rules; §5 states the two places this PRD changes them. The PRD extends the brief with visual planning, day-frame time logging, retrospective insight, a three-level role model, in-app messaging, and two-way integration with external systems.

The product already exists in part (`webapp/`). Each requirement is marked **Built** or **New**, so the gap between this PRD and the code is visible.

**Implementation status (2026-12-14):** FR-1 to FR-27 are implemented in `webapp/` (the Built/New markers below record where each requirement started). Covered by 146 unit tests and 17 end-to-end test runs. FR-22/FR-23 (Tripletex) are tested against recorded API responses and were verified live against the Tripletex test environment on 2026-12-13. `docs/sporbarhet.md` maps each requirement to code, tests and commits.

Vocabulary is fixed in §3 Glossary. Features are grouped in §4 with globally numbered requirements (FR-n). Inferences not confirmed by the product owner are tagged `[ASSUMPTION]` and indexed in §13. API mapping lives in `addendum.md`; every decision is logged in `.memlog.md`.

### 0.1 How this PRD was made
The product owner (Niklas Gjertsen) supplied the journeys, roles, scope and success goals in a coached session with an AI assistant (Claude, using the BMAD `bmad-prd` workflow). He then delegated the remaining open choices to the assistant. Those choices are listed here so they can be told apart from his own:

- Plan blocks are not written to Tripletex in v1 (FR-23).
- Contact rules between roles (FR-19).
- Deviation threshold of 5 percentage points (Glossary: Deviation) and the definition of strongest period.
- Trend insights are private to the consultant (FR-11, §7).
- Year-end rule for the warning (§5, item 2).
- Trend insights expressed in percentage points, shown from a 3-point difference (FR-11).
- Each integration is linked to one consultant (FR-21–FR-23).
- Project list = last 90 days plus accepted join requests (Glossary).
- Definitions of unbilled time and unplanned capacity (Glossary).

### 0.2 Changes from the brief
- **Live Tripletex** was out of scope in the brief; it is in scope here, including writing hours back (FR-22, FR-23). Clockify is added as a second integration (FR-21).
- **Roles:** the brief had one leader role and two or three test users; this PRD has three roles (FR-20).
- **Planning:** the monthly hours-per-day form is replaced by the visual planner (§4.2). It still meets the brief's criterion that declaring upcoming work uses selection, not free text.
- **Warning rule:** planned hours come from plan blocks, and December has its own coming period (§5).
- **Role of the language model:** the brief limited it to rephrasing the hint. Since 2026-12-13 it can also hold a conversation and propose a week plan (FR-27), at the product owner's request. The core rule from the brief still holds: calculations are rule-based, every proposal is checked by rules, nothing is saved until the consultant approves, and rule-based answers are used without a key.
- **New:** day frame, retrospective insight, open projects and messaging.

## 1. Vision

Consultants are measured on one number — the share of their working time that is billable — yet the systems that record their hours only tell them what already happened. Faktureringsassistent is an add-on to the company's existing time-tracking or accounting system. It turns that record into something a consultant can act on: where they stand, a visual way to plan the weeks ahead, and a clear view of when they did their best work.

**The bet: utilization is a symptom of whether people have good work, and good work is easiest to find when empty weeks are visible early to both the consultant and the leader who has projects needing people.** So the product shows coming weeks without planned work in red, lists projects that need people, and lets consultants and leaders reach each other in the app. Higher utilization should follow from that, not from pressure; the product is built to avoid feeling like surveillance.

For the numbers to be right, hours must be logged — so logging must be the easiest part. Filling a 7.5-hour day by dragging project blocks into it should be faster than the source system's form, and the hours are written back to the source system so invoicing still works there.

## 2. Target User

### 2.1 Jobs To Be Done

- **Consultant:** "Tell me, without doing maths, whether I'm on track — and help me fill my coming weeks with billable work before they become a shortfall."
- **Consultant:** "Let me log today's hours in seconds, in a way that shows how my day was actually spent."
- **Consultant:** "Show me when I was at my best and what I was working on then."
- **Portfolio manager:** "Show me who in my portfolio has room, and help me get them onto projects that need people."
- **Managing director:** "Show me across the company where performance deviates from what we expect — problems and successes — so I can act early."

### 2.2 Non-Users (v1)

- Accounting and invoicing staff: the product never creates or edits invoices.
- HR and payroll: absence is read only as far as it affects available hours.
- The consulting company's customers.

### 2.3 Key User Journeys

- **UJ-1. Vilde plans her week on Monday morning.**
  Vilde Andersen is a consultant with a yearly 80 % target. On Monday morning she picks herself in the test-user picker to see how the week looks, check she is on target and plan the week. Her **dashboard** shows billable hours for recent weeks against the weekly hours her target requires. She opens the **planner**: a month of weeks, with her **project list** alongside. She drags Kjernebank onto week 50 and sets 22.5 h; for Wednesday she drags a separate 3 h block of Netthandel onto the day. Each week's **projected utilization** updates as she drags. **Climax:** the red marking of **unplanned capacity** disappears from the weeks she has filled, and the month's projected utilization reaches her target. **Resolution:** she closes the app with her week planned. **Edge case:** if her own projects cannot fill the weeks, she opens **open projects** and sends a **join request** (UJ-5).

- **UJ-2. Vilde fills her day at five o'clock.**
  At the end of the day Vilde opens the **day frame** for today: a 7.5-hour frame with today's plan blocks offered as starting blocks. She drags them in, resizes Kjernebank from 4.5 h to 5 h, adds 2.5 h of internal time, and saves. Her utilization numbers update immediately, and the hours are written to Tripletex. **Edge case:** if Tripletex rejects an entry (for example, the week is already approved), the block stays in the app marked **not sent**, with the reason and a retry button.

- **UJ-3. Vilde looks back before her development talk.**
  Vilde opens **insight**. A timeline shows her utilization rate month by month against target. Below it, **trend insights** in plain Norwegian: "Fra august til november var faktureringsgraden din 12 prosentpoeng høyere enn fra januar til mars", and for her **strongest period**, the projects that made up most of the billable hours. **Resolution:** she goes into the talk with concrete evidence of where she does her best work. Only Vilde sees these insights.

- **UJ-4. Line follows up the company.**
  Line Haugen is managing director and motivated by results. She opens the **team overview**, which for her covers the whole company: every consultant's **expected performance** against actual billable hours, with **deviations** flagged in both directions. A grid of consultants × weeks shows **unbilled time** in past weeks and unplanned capacity in coming weeks in red. **Climax:** she spots two consultants with empty coming weeks and sends each a **message**. **Resolution:** they see it on their dashboards and reply in the app.

- **UJ-5. Ola fills a project that needs people.**
  Ola Berg is **portfolio manager** for the banking portfolio. A project needs more capacity, so he marks it **open**, wanting 15 h per week. He checks his portfolio's week grid, sees which of his consultants have unplanned capacity, and messages one. When Vilde's join request arrives as a message, he accepts it, and the project appears in her project list. `[ASSUMPTION: journey inferred from the role description; not narrated by the product owner.]`

## 3. Glossary

- **Consultant** — Logs hours and has a target. Belongs to the portfolios of the projects in their project list.
- **Portfolio** — A group of projects of one type, led by one portfolio manager. Each project belongs to exactly one portfolio.
- **Portfolio manager** — Leads one portfolio; sees the consultants who belong to it; marks its projects as open.
- **Managing director** — Sees all consultants and portfolios.
- **Role** — Consultant, portfolio manager or managing director. Each test user has exactly one role.
- **Project** — Work for a customer (billable) or internal work (not billable).
- **Project list** — A consultant's projects: those with time entries or plan blocks in the last 90 days, plus open projects whose join request was accepted.
- **Time entry** — Hours actually worked: consultant, date, project (if billable), hours, type (billable, internal, vacation, sickness), source (manual, Clockify or Tripletex), and for manual entries a send status (sent, not sent) when Tripletex is linked.
- **Plan block** — Hours a consultant expects to work on a project, placed on a whole week or a single day in the future.
- **Target** — Yearly utilization target, 80 % by default, overridable per consultant.
- **Available hours**, **utilization rate (YTD)**, **warning**, **hint** — As defined in the brief's **Beregningsregler**, adjusted by §5.
- **Weekly target hours** — Target × available hours in that week.
- **Projected utilization** — (billable hours YTD + billable plan-block hours in the period) / (available hours YTD + available hours in the period).
- **Unplanned capacity** — Available hours in a future week or day not covered by plan blocks (billable or internal). Planning internal work also removes it.
- **Unbilled time** — In a past week: weekly target hours minus billable hours, when positive. A consultant exactly on target has none.
- **Planner** — The consultant's view for creating plan blocks across weeks and days.
- **Day frame** — The view for logging one day: a 7.5-hour frame filled with project blocks.
- **Insight** — The consultant's view of their own history: timeline and trend insights.
- **Team overview** — The leaders' view of consultants in scope: portfolio for a portfolio manager, the whole company for the managing director.
- **Open project** — A project its portfolio manager has marked as needing capacity, with hours per week wanted.
- **Join request** — A consultant's request to work on an open project.
- **Message** — An in-app message between a consultant and a portfolio manager or the managing director.
- **Expected performance** — Target × available hours YTD: the billable hours needed to be exactly on target.
- **Deviation** — Utilization rate minus target, flagged when its absolute value exceeds 5 percentage points.
- **Strongest period** — The run of at least two consecutive complete months with the highest utilization rate in the current year.
- **Trend insight** — A rule-generated statement about a consultant's own history.
- **Integration** — A connection to an external system (Clockify, Tripletex), configured with keys and linked to one consultant.
- **Linked consultant** — The consultant an integration's keys belong to.
- **Synchronization** — Fetching time entries from an integration and mirroring them without duplicates.

## 4. Features

### 4.1 Consultant Dashboard

**Description:** The consultant's landing screen: where they stand, the warning and hint from the brief, and their messages. Realizes UJ-1.

#### FR-1: Weekly history against target — *New*
A consultant can see billable hours per week for at least the 12 most recent completed weeks, as a chart with their weekly target hours. Realizes UJ-1.

**Consequences (testable):**
- Weeks below weekly target hours are visually distinct from weeks at or above, by colour and by label.
- Totals match the utilization rules in §5.

#### FR-2: Status, warning and hint — *Built, changed*
A consultant can see their utilization rate (YTD), status (on target / warning / critical) and the rule-based hint.

**Consequences (testable):**
- The brief's three worked examples pass as unit tests.
- Planned billable hours for the warning rule come from plan blocks (§5), replacing the monthly plan form.
- When the yearly target can no longer be reached before year-end, the hint says so and does not suggest catching up next year.

#### FR-26: Actionable suggestions — *New (added 2026-12-10)*
The dashboard shows up to three suggestions, each with an action, instead of only a status sentence. Realizes UJ-1, UJ-4.

**Consequences (testable):**
- Unplanned capacity in the next four weeks → «Plan» and «Tell <nearest leader>», which opens an editable, pre-written message. Nearest leader = the portfolio manager of the portfolio with most of the consultant’s hours in the last 90 days, otherwise the managing director.
- Unplanned capacity and an open project → a link to the project.
- A strongest period clearly above the year’s rate → names the project worked on then, with a link to plan more of it.
- A warning → the shortfall as extra billable hours per remaining week, or an honest statement when it cannot be reached this year.
- All numbers come from the rules; no suggestion when nothing needs doing.

#### FR-27: Talk about the hint and structure the week — *New (added 2026-12-13)*
The consultant can have a conversation about the hint and get help structuring the week. The dashboard invites them to, with ready-made questions and follow-ups. Realizes UJ-1.

**Consequences (testable):**
- The conversation opens from a button in the lower right corner of every consultant page, and from the hint. On wide screens it sits beside the page, and it is kept when the consultant moves between pages.
- The assistant can propose plan blocks for unplanned time in the four weeks shown on the dashboard. Nothing is saved until the consultant approves the proposal.
- The consultant can ask for changes to a week that is already planned ("2 hours every day"). The proposal is then the whole new plan for the rest of that week and replaces the old one on approval, unless the week was changed in the meantime.
- Every proposal is checked by rules, whoever wrote it: only the consultant's own and internal projects, whole half hours, and never more than the unplanned hours that day, or the available hours when it replaces a week. The check is repeated on approval, so the same proposal cannot be added twice.
- Proposals are realistic: about as many billable hours per day as the consultant has had in the last 90 days, not full days, unless the consultant asks for more. Christmas Eve and New Year's Eve are kept free.
- The assistant tells what is possible: the projection at the usual pace, the highest possible rate this year, and the hours the target means in the coming months. It suggests open projects (FR-17) with a link to join.
- The app, not the language model, calculates the projected utilization shown with a proposal.
- When the yearly target can no longer be reached, the answer says so.
- Without an API key, or when the language model fails, rule-based answers cover the three ready-made questions, including a proposed week, and simple changes to it (hours per day, one day to another project, removing a day).
- Answers written by the language model are labelled, and marked when they contain a number the app cannot trace to its data.
- Only the consultant can use their own conversation; it is not stored.
- Calls to the language model are capped per minute and per day, because the public demo has no passwords. Above the cap, the rule-based answers are used.

#### FR-3: Messages on the dashboard — *New*
A consultant sees the number of unread messages and the latest messages on the dashboard. Realizes UJ-4.

**Consequences (testable):**
- The dashboard shows the unread count and the three most recent messages; opening one marks it read.

### 4.2 Visual Planner

**Description:** A month of weeks (and their days) where a consultant drags projects from their project list onto weeks or days. Projected utilization updates while planning. Realizes UJ-1.

#### FR-4: Plan by week or by day — *New*
A consultant can create a plan block by dragging a project onto a week or a day and setting its hours in half-hour steps; and move, resize or delete plan blocks. Any project in the company can be planned on; planning on a project adds it to the consultant’s project list.

**Consequences (testable):**
- A week block covers the whole week; a day block covers that day only.
- Plan blocks cannot be placed on past days or on days without available hours (weekends, public holidays), nor on a week with no working time left.
- Norwegian public holidays, Christmas Eve and New Year's Eve are named in the calendar. Christmas Eve and New Year's Eve are not public holidays, so they still count as available hours (§5).
- The planner opens on the first week with working time left: on a weekend, that is the next week. *Changed 2026-12-13.*
- Everything that can be dragged has a visible grip, and all valid drop targets are outlined while dragging. *Added 2026-12-13.*
- Every drag-and-drop action has a keyboard/form equivalent.
- The planner shows the current month and the next two; a week that spans two months is shown whole.
- The default view is a week calendar (days as columns, hours from 08:00 downwards, a «whole week» row at the top for week blocks, as in common calendar tools); a month view lists all weeks with their capacity. *Added 2026-12-10 at the product owner’s request.*

#### FR-5: Live projected utilization — *New*
While planning, the consultant sees projected utilization per week and for the month, updated on every change. Realizes UJ-1.

**Consequences (testable):**
- Values follow the Glossary definition and update without reloading the page.

#### FR-6: Unplanned capacity in red — *New*
Future weeks and days with unplanned capacity are marked red with the number of unplanned hours.

**Consequences (testable):**
- A week is marked when plan blocks cover less than its available hours; marking is red plus a text label ("12 t ledig"), never colour alone.

### 4.3 Day Frame Time Logging

**Description:** The fastest way to log a day: drag project blocks into a 7.5-hour frame. Realizes UJ-2.

#### FR-7: Fill a day with blocks — *New (replaces the current form)*
A consultant can open the day frame for any day from 1 January up to today, drag project blocks into it, resize them in half-hour steps, and save. Each block becomes a time entry.

**Consequences (testable):**
- Today's plan blocks are offered as starting blocks.
- The frame shows hours remaining to 7.5 h. Days may exceed 7.5 h up to 24 h.
- Existing validation applies: real date, not in the future, current year, at most 24 h per day, billable blocks need a billable project.

#### FR-8: Integration entries shown as filled — *New*
Time entries synchronized from an integration appear in the day frame as filled, marked with their source, and cannot be edited in the app.

#### FR-9: Delete a manual entry — *Built*
A consultant can delete a time entry they created in the app.

### 4.4 Retrospective Insight

**Description:** A consultant's look back at their own year. Retrospective only. Visible only to the consultant. Realizes UJ-3.

#### FR-10: Utilization timeline — *New*
A consultant can see their utilization rate per month for the current year, against target, as a chart.

**Consequences (testable):**
- Each month's value = billable hours / available hours in that month; the current month is shown up to today and labelled as incomplete.
- Months with no available hours (e.g. a full month of vacation) are shown as gaps, not as 0 %.

#### FR-11: Trend insights — *New*
The consultant sees up to three trend insights:
1. Strongest period compared with weakest period (each at least two consecutive months), in percentage points.
2. The last three complete months compared with the year so far.
3. The projects that made up most of the billable hours in the strongest period (top three, with hours).

**Consequences (testable):**
- Insights 1 and 2 are shown only when the difference is at least 3 percentage points; none are shown with fewer than three complete months of data.
- Every number in the text equals the value computed from time entries.
- An LLM may rephrase the text only; the rule-based text is the fallback (brief, **AI-rolle (presisert)**).
- Portfolio managers and the managing director cannot see trend insights.

### 4.5 Team Overview and Deviations

**Description:** Portfolio managers see their portfolio; the managing director sees everyone. Realizes UJ-4, UJ-5.

#### FR-12: Expected vs actual — *Built, extended*
A portfolio manager or managing director sees, in the team overview, for each consultant in scope, expected performance, billable hours YTD, utilization rate, target and status.

**Consequences (testable):**
- Every number equals what the consultant sees on their own dashboard for the same date.
- A portfolio manager's list contains exactly the consultants belonging to their portfolio.

#### FR-13: Deviations both ways — *New*
Consultants with a deviation are flagged, positive and negative, and the list can be filtered by direction and sorted by deviation.

#### FR-14: Capacity grid — *New*
A portfolio manager or managing director sees a grid of consultants × weeks (the last four and the next eight) with unbilled time and unplanned capacity marked red with hours.

**Consequences (testable):**
- A past week is red only when the consultant has unbilled time (billable hours below weekly target hours); a consultant on target shows no red.
- A future week is red when it has unplanned capacity; the cell shows the hours.

#### FR-15: Read-only consultant view — *Built*
Leaders can open a consultant's status read-only; they never log hours or plan on a consultant's behalf.

### 4.6 Open Projects and Join Requests

**Description:** Portfolio managers flag projects that need people; consultants find them and ask to join. Realizes UJ-1 (edge case), UJ-5.

#### FR-16: Mark a project as open — *New*
A portfolio manager can mark a billable project in their portfolio as open, with hours per week wanted and an optional note, and close it again.

**Consequences (testable):**
- An opened project appears in consultants' open-project list (FR-17) immediately; a closed one disappears, and pending join requests for it are declined automatically.
- A portfolio manager cannot open projects outside their portfolio.

#### FR-17: Browse open projects — *New*
A consultant can see all open projects with portfolio, customer, hours per week wanted and note.

#### FR-18: Request to join — *New*
A consultant can send a join request; the portfolio manager receives it as a message and accepts or declines. On acceptance the project enters the consultant's project list.

**Consequences (testable):**
- A consultant cannot send a second request for the same open project while one is pending.

### 4.7 In-App Messaging

**Description:** Messaging so that following up free capacity happens in the app. Realizes UJ-4, UJ-5.

#### FR-19: Send and reply — *New*
- A portfolio manager can message consultants in their portfolio.
- The managing director can message any consultant.
- A consultant can message their portfolio managers and the managing director.
- Anyone can reply to a message they received.

**Consequences (testable):**
- Messages are in-app only (no email/Slack), as decided in the brief.
- A recipient's unread count drops when they open the message.

**Out of Scope:** attachments, group conversations, push notifications.

### 4.8 Roles and Access

#### FR-20: Three roles via test-user picker — *Built, extended*
The start page lets you pick a test user as consultant, portfolio manager or managing director. No real authentication (as in the brief).

**Consequences (testable):**
- Test data: 30 consultants, two portfolio managers with separate portfolios, one managing director.
- A consultant sees only their own data; a portfolio manager only their portfolio's consultants; the managing director everyone. Requests for data outside the user's scope are refused by the server, not only hidden in the UI.

### 4.9 Integrations

**Description:** The product is an add-on. A common integration layer turns each system's data into time entries, so adding a system does not change the rest of the product. Each integration is optional, configured by keys, and linked to one consultant.

#### FR-21: Clockify synchronization — *Built*
The linked consultant can synchronize their Clockify time entries for the current year up to today.

**Consequences (testable):**
- Billable → billable time entry, otherwise internal. Unknown projects are created. Running timers are skipped.
- Repeated synchronization creates no duplicates; changes and deletions in Clockify are mirrored; manual entries are never touched.
- Only the linked consultant sees the synchronize button. `[Changed: today any consultant can synchronize.]`

#### FR-22: Tripletex synchronization — *New*
The linked consultant can synchronize their Tripletex time entries, with the same guarantees as FR-21. Chargeable hours become billable time entries.

**Consequences (testable):**
- Works against the Tripletex test environment with consumer and employee tokens.
- Correctness is covered by automated tests using recorded API responses, runnable without network.

#### FR-23: Hours logged in the app are written to Tripletex — *New*
When Tripletex is linked, time entries the linked consultant creates, changes or deletes in the app are written to Tripletex. This is what lets the app replace logging in Tripletex. Realizes UJ-2.

**Consequences (testable):**
- Written entries keep their Tripletex id, so synchronization (FR-22) does not duplicate them.
- If writing fails, the entry stays in the app as **not sent**, with Tripletex's reason and a retry action. Nothing is lost silently.
- Entries that originated in Tripletex are edited in Tripletex, not in the app.
- Plan blocks are not written to Tripletex in v1; Clockify is read-only.

#### FR-25: Create a project — *New (added 2026-12-10)*
Any signed-in user can create a project from the planner or the day frame (name, customer, billable or internal, optional portfolio) and use it immediately.

**Consequences (testable):**
- Names are 2–80 characters and unique (case-insensitive); billable projects need a customer; internal projects have no portfolio.

#### FR-24: Integrations are optional and documented — *Built*
The product runs fully with no keys. The README lists every key, what it enables and where to get it (lecturer requirement). `.env.example` is in Git; `.env.local` never is.

`[NOTE FOR PM: FR-22/FR-23 can only be verified live with a Tripletex test account. Without one by 15.12, they are delivered tested against recorded responses only — state this in the README and reflection report.]` *Resolved 2026-12-13: verified live against the test environment.*

## 5. Calculation Rules

The brief's **Beregningsregler** apply, with three changes:

1. **Planned billable hours** for the warning rule = billable plan-block hours in the coming period (replaces the monthly hours-per-day plan).
2. **Coming period** = next calendar month, except in December, when it is the rest of December (tomorrow to 31 December). The target is yearly, so the warning never mixes two years.
3. **"Today"** for all calculations is configurable (`AS_OF_DATE`); default is the seed data's date, so the demo is reproducible.

## 6. Cross-Cutting Non-Functional Requirements

- **No keys needed.** All features work on simulated data with no integration configured.
- **Secrets stay out of Git.** Keys live in Git-ignored `.env.local`.
- **Fictional data only** in the repository.
- **Accessibility.** Every drag-and-drop action has a keyboard/form alternative; red status always has a text label.
- **Responsive.** Planner, day frame and overviews are usable at 400 px width.
- **Language.** User interface in Norwegian.
- **Performance.** With 30 consultants and a full year of entries, every page loads in under one second on a developer laptop.
- **Testability.** Calculation rules, insight rules, validation, access rules and integrations have automated tests that run without network; the drag-and-drop flows have end-to-end tests.

## 7. Privacy and Trust

Time entries and utilization rates are personal data about work performance. Consistent with the vision:

- Access follows roles strictly (FR-20), enforced on the server.
- Trend insights are private to the consultant (FR-11).
- The conversation (FR-27) sends utilization figures, plans and project names to Anthropic when a key is configured, but not the consultant's name. Without a key nothing leaves the app.
- Leaders see status and capacity, never the consultant's day-by-day entries beyond the read-only status view (FR-15).

## 8. Non-Goals

- Not a system of record: the source system remains the truth for invoicing.
- No invoice creation or editing.
- No real authentication, registration or multi-company support.
- No email, Slack or push notifications.
- No AI forecasts. Projections come from the consultant's own plan; insights are rule-based and retrospective.
- No autonomous agent. The assistant (FR-27) answers and proposes when asked; the consultant decides.

## 9. MVP Scope

### 9.1 In Scope (15 December 2026)
FR-1 to FR-27.

### 9.2 Out of Scope
- More integrations (Harvest, Toggl, CSV import); the integration layer is built for them.
- Writing plan blocks to Tripletex; writing to Clockify.
- Linking more than one consultant per integration key.

## 10. Risks

- **Scope against time.** 24 requirements, of which 17 are new, in six days. Mitigation: build in feature order §4.2 → 4.3 → 4.5 → 4.4 → 4.6/4.7 → 4.9, so the core planning and logging flows are finished first.
- **Tripletex unverified live** (see note under FR-24). *Resolved 2026-12-13.*

## 11. Success Metrics

Defined for a real pilot; in the course trial they are demonstrated on simulated data. The goals come from the product owner; the numeric targets are assumptions. `[ASSUMPTION: SM-1–SM-4 targets]`

**Primary**
- **SM-1: Consultants log hours in the app.** Share of time entries created in the app rather than in the source system. Target: over 50 % after three months. Validates FR-7, FR-23.
- **SM-2: Utilization rate rises.** Average utilization rate against the year before. Target: +2 percentage points. Validates FR-4 – FR-6, FR-16 – FR-18.

**Secondary**
- **SM-3: Financial awareness.** Share of consultants whose next four weeks have no unplanned capacity. Target: over 70 %. Validates FR-4 – FR-6.
- **SM-4: Free capacity found early.** Median days from a week first showing unplanned capacity to a message or accepted join request for that consultant. Target: under 5 working days. Validates FR-14, FR-16 – FR-19.

**Counter-metrics (do not optimize)**
- **SM-C1: Feeling watched.** Consultants' reported sense of being monitored (pilot survey). Must not rise. Counterbalances SM-2.
- **SM-C2: Plans versus reality.** Gap between planned and actual billable hours per week. Padding plans to remove red would make SM-3 meaningless. Counterbalances SM-3.

## 12. Open Questions

1. Can we get a Tripletex test account before 15 December? (Affects verification of FR-22, FR-23.) **Answered 2026-12-13:** yes. Fetching, writing, changing and deleting were verified against the test environment.
2. Should the standard day come from Tripletex (`/employee/standardTime`) instead of fixed 7.5 h? Deferred to after v1.

## 13. Assumptions Index

- §2.3 UJ-5 — The portfolio manager journey is inferred, not narrated.
- §11 — Numeric targets for SM-1 to SM-4 (50 %, +2 pp, 70 %, under 5 working days).
