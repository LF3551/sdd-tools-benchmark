---
title: "BILL-214: mid-period plan change"
ticket: ""
source: "TICKET.md"
status: built
interactive: false
review: "medium"
baseline_revision: "8808c49b2cf25a018157381021edf8bfeab5ad28"
---

## Verification & AC Proof

`npm test`: 40 of 40 pass (5 existing, 35 new). `npm run typecheck`: exit 0.

| ID | Implementation | Executed Test (tests/change-plan.test.ts) | Observed Result |
|---|---|---|---|
| Upgrades | src/subscriptions.ts `changePlan`, `upgradeCharge` | `changePlan upgrades` | pass |
| Downgrades, Monthly and annual, Pending changes | src/subscriptions.ts `changePlan` | `changePlan scheduled changes` | pass |
| Same plan, Status, Seats, Order of checks | src/subscriptions.ts `changePlan` | `changePlan refusals` | pass |
| Trials | src/subscriptions.ts `changePlan` | `changePlan trials` | pass |
| No mutation of input | src/subscriptions.ts `changePlan` | `changePlan input` | pass |
| Renewal | src/subscriptions.ts `renew` | `renew with a pending change` | pass |

## Review

Level `medium`, one fresh reviewer on the session's default subagent. Verdict: no findings, no rejected findings, no coverage gaps.

Rulings are in `RUNLOG.md`.
