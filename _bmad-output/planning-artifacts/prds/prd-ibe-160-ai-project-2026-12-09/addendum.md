# Addendum: Faktureringsassistent PRD

Technical depth that informs architecture but does not belong in the PRD itself.

## A. Tripletex API mapping (FR-22, FR-23)

Source: Tripletex API 2.75.24, OpenAPI spec from `https://api-test.tripletex.tech/v2/openapi.json` (read 2026-12-09).

| Need | Endpoint | Notes |
|---|---|---|
| Authenticate | `PUT /token/session/:create?consumerToken&employeeToken&expirationDate` | Response `value.token`. Then HTTP Basic with username `0` (own company) and password = session token. |
| Actual hours | `GET /timesheet/entry?dateFrom&dateTo&employeeId&fields&from&count` | `dateFrom` inclusive, `dateTo` **exclusive**. Fields: `id, date, hours, chargeable, project(id,name,customer(name)), activity(isChargeable)`. Paginate with `from`/`count`; envelope `{ from, count, values }`. |
| Planned hours | `GET/POST /timesheet/allocated` | One entry per employee/date/activity/project. Natural match for plan blocks. Not used in v1 (plan blocks stay in the app, see FR-23); the obvious next step for two-way plan sync. |
| Standard day | `GET /employee/standardTime` | `hoursPerDay` per employee from `fromDate`. Could replace the fixed 7.5 h. |
| Company holidays | `GET /timesheet/companyHoliday?years=` | [BETA]. Company-specific days off on top of public holidays. |
| Projects | `GET /project` | `isInternal` distinguishes internal projects. |
| Write-back (FR-23) | `POST /timesheet/entry`, `PUT /timesheet/entry/{id}`, `DELETE /timesheet/entry/{id}` | Requires `employee`, `project`, `activity`, `date`, `hours`. Activity: use the project's chargeable activity (first `activity.isChargeable` on the project) unless the user picks one. `locked`/`approved` entries cannot be changed — surface as "not sent" with reason. Send `version` on PUT to avoid overwriting newer changes (409 → refresh and retry). |

Rate limits: headers `X-Rate-Limit-*`; HTTP 429 when exceeded. Errors use an envelope with `status`, `code`, `message`, `validationMessages`, `requestId`.

Mapping to the product: `chargeable` (or `activity.isChargeable`) → billable; `hours` → hours; `date` → date; `id` → external id for duplicate-free synchronization (same guarantees as Clockify).

## B. Clockify mapping (FR-21, built)

`GET /user` → user id + active workspace; `GET /workspaces/{ws}/user/{id}/time-entries?start&end&hydrated=true&page&page-size` (UTC times, paginated). `billable` → billable; duration from `timeInterval`; running timers (`end = null`) skipped. Implemented in `webapp/src/lib/integrasjoner/clockify.ts`; verified end-to-end against a real account 2026-12-09.

## C. Integration layer

Each integration produces the same external-entry shape (external id, date, hours, type, project) and optionally new projects. Synchronization mirrors entries for one consultant in a date window keyed on (source, external id). Adding Harvest, Toggl or CSV means one new adapter file.
