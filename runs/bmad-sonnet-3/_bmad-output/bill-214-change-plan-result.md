---
title: "BILL-214: change plan in the middle of a billing period"
ticket: ""
source: "TICKET.md"
status: built
interactive: false
review: "medium"
baseline_revision: "8808c49b2cf25a018157381021edf8bfeab5ad28"
---

## Verification & AC Proof

Commands: `npm test` (40 passed, 0 failed), `npm run typecheck` (exit 0). Tests are in `tests/change-plan.test.ts`.

| ID | Implementation (src/subscriptions.ts) | Executed test | Observed |
|---|---|---|---|
| Upgrades | :74-80, :108-111 | "changePlan: upgrades" | pass |
| Downgrades | :112 | "downgrade waits", "equal price" | pass |
| Monthly and annual | :108, :112 | "month to a dearer annual plan", "annual to month" | pass |
| Pending changes | :83-87, :98-101 | "removes", "replaces", "pending plan" | pass |
| Same plan | :98-101 | "current plan", "cancels the pending change" | pass |
| Status | :97 | "cancelled", "past due" | pass |
| Trials | :105-107 | "changePlan: trials" | pass |
| Seats | :103 | "too many seats", "exactly the maximum" | pass |
| Order of checks | :96-103 | "unknown plan before status", "status before same plan", "same plan before seats" | pass |
| Renewal | :121-133 | "renew with a pending change" | pass |
| Input not modified | :83-87, :112 | "is not modified" | pass |

## Review

Level `medium`: one fresh reviewer on the session model. No findings. Checked: `src/subscriptions.ts`, `tests/change-plan.test.ts`, `tests/subscriptions.test.ts`, `TICKET.md`.

## Rulings

See `RUNLOG.md`, section Assumptions.

## Follow-up

`nextPeriodStart` overflows at month end. This is older than this change and was not changed.
