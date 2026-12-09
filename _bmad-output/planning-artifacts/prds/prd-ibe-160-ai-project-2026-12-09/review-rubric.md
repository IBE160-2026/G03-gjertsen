# PRD Quality Review — Faktureringsassistent (round 2, reviewing draft v2)

Reviewer: Claude (inline rubric walk, not an independent subagent — treat as self-review).

## Overall verdict
The PRD has a real thesis (visible empty weeks → people find good work → utilization follows) and its features follow from it; journeys are concrete and the Built/New marking makes it honest about the existing code. But one definition is broken in a way that would make the main visual signal useless (every past week turns red), several FRs have no testable consequence, and the document hides which decisions were the product owner's and which were delegated to the AI — a transparency gap that matters in a course about programming with AI. Fixable in one pass.

## Decision-readiness — adequate
Decisions are stated as decisions (§5 year-end rule, FR-23 write-back, contact rules in FR-19). Risks are named with a mitigation order (§10). However, the reader cannot see that roughly ten choices (thresholds, year-end rule, insight privacy, linked consultant) were delegated by Niklas to Claude on 2026-12-09; they read as product-owner decisions.

### Findings
- **high** Delegated decisions invisible (§0, §5, FR-11, FR-13, FR-19, FR-21) — the memlog records them as delegated, the PRD does not. *Fix:* add a "Decisions delegated to the AI assistant" list in §0 or a new section, pointing to `.memlog.md`.
- **high** Changes to the brief are scattered (§0, §4.8, §4.9) — the brief put live Tripletex and more than one leader out of scope; the PRD reverses both without saying so in one place. *Fix:* add "Changes from the brief" to §0.

## Substance over theater — strong
Vision states a falsifiable bet. NFRs have bounds (400 px, < 1 s, keyboard equivalents). No persona theater: each UJ drives FRs.

## Strategic coherence — adequate
Feature build order in §10 follows the thesis. Counter-metrics present and specific.

### Findings
- **medium** Success-metric targets are invented (§11: 50 %, +2 pp, 70 %, < 5 days) — not stated by the product owner, not tagged. *Fix:* tag as `[ASSUMPTION]` and index.

## Done-ness clarity — thin
### Findings
- **critical** "Unbilled time" makes every past week red (§3, FR-14) — defined as available hours not covered by billable entries; a consultant at exactly 80 % target has ~7.5 unbilled hours every week, so the grid is all red and the signal carries no information. *Fix:* unbilled time = weekly target hours − billable hours, when positive; red only then.
- **high** FR-3, FR-10, FR-12, FR-16 have no testable consequence. *Fix:* add one or two each.
- **medium** FR-6 / FR-14 — future "unplanned capacity" includes internal time? Plan blocks may be on internal projects; say so, so internal plans also clear the red.
- **low** FR-4 "current month and the next two" — clarify that weeks spanning months show whole.

## Scope honesty — strong
Non-goals do work; out-of-scope list explicit; risk of 17 new FRs in six days named; NOTE FOR PM on Tripletex verification.

## Downstream usability — adequate
### Findings
- **medium** Glossary drift: "company overview" (UJ-4) vs "team overview" (§4.5 heading); "planner", "insight", "test-user picker" used as surface names but not defined. *Fix:* add Team overview, Planner, Insight to the Glossary and use one name.
- **low** FR IDs renumbered since draft v1 (write-back kept FR-23; Tripletex sync is now FR-22, optional-integrations FR-24). Memlog entries before round 1 refer to old numbering. *Fix:* log the renumbering.

## Shape fit — strong
Multi-role product with UX-driven requirements → journey-led shape fits. Five UJs, all with named protagonists.

## Mechanical notes
- Assumptions Index has one entry; SM targets need adding once tagged.
- FR-21 carries an inline "[Changed: …]" note — fine, but also list it under "Changes from the brief/current code".
- Brief success criterion "declaring upcoming work takes selectable-option interaction, not free text" — still satisfied by the planner; worth stating, since the monthly form is being replaced.
