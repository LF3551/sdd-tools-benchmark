---
title: "BILL-214: change plan in the middle of a billing period"
ticket: ""
source: "TICKET.md"
status: built
interactive: false
review: "medium"
baseline_revision: "fc7b5911250231b6690d96cc9b578a8e0771dac3"
---

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
|----|----------------------------|-------------------------|-----------------|
| changePlan added | src/subscriptions.ts `changePlan` | tests/change-plan.test.ts | pass |
| Upgrades apply now, prorated (except annual to monthly, see RUNLOG.md 2) | src/subscriptions.ts `changePlan` | "changePlan upgrades" | pass |
| Downgrades wait, no refund | src/subscriptions.ts `changePlan` | "changePlan downgrades" | pass |
| renew applies a waiting change | src/subscriptions.ts `renew` | "is applied and charged by renew" | pass |
| Tests and typecheck pass | - | `npm test`; `npm run typecheck` | 29/29; exit 0 |

## Review

Level: medium, one fresh reviewer. No code defects.

- Annual to dearer monthly waits for renewal: kept as a ruling (no refunds); the owner should confirm.
- `past_due` rule missing from the doc comment: fixed.
- `renew` does not recheck `maxSeats` for a waiting plan: rejected, nothing in this repo changes seats.
- Month-end overflow in `nextPeriodStart`: predates this change, not fixed.
