---
title: "BILL-214 change plan mid-period"
ticket: ""
source: "TICKET.md"
status: built
interactive: false
review: "medium"
baseline_revision: "7864f5eb9f9a6955f34298e5ae40863b008f7880"
---

## Verification & AC Proof

`npm test`: 2 files, 33 tests passed. `npm run typecheck`: exit 0. Tests are in `tests/change-plan.test.ts`.

| ID | Implementation (src/subscriptions.ts) | Executed test | Observed |
|---|---|---|---|
| Upgrades | line 97 | "changePlan: upgrades" | passed |
| Downgrades | line 134 | "schedules a downgrade", "equally priced" | passed |
| Monthly and annual | line 129 | "monthly to a more expensive annual", "annual to monthly" | passed |
| Pending changes | line 113 | "replaces", "removes", "refuses the current plan and the pending plan" | passed |
| Same plan | line 121 | "cancels the pending change" | passed |
| Status | line 112 | "refuses a cancelled / past_due subscription" | passed |
| Trials | line 122 | "changePlan: trials" | passed |
| Seats | line 117 | "too many seats", "exactly the seat limit" | passed |
| Order of checks | line 109 | "reports the first refusal in order" | passed |
| Renewal | line 75 | "renew with a pending change" | passed |

## Review

Level medium, one fresh reviewer. Verdict: no findings. No rejected findings.
