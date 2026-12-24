---
title: "Mid-period plan change"
ticket: ""
source: "TICKET.md"
status: built
interactive: false
review: "medium"
baseline_revision: "fc7b5911250231b6690d96cc9b578a8e0771dac3"
---

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
|---|---|---|---|
| changePlan exists | src/subscriptions.ts `changePlan` | `npm test` | 30/30 pass |
| Upgrade applies now, prorated | src/subscriptions.ts `changePlan` | "upgrades at once...", "prorates an annual upgrade", "starts a new year..." | pass (annual to monthly waits, see RUNLOG.md) |
| Downgrade waits, no refund | src/subscriptions.ts `changePlan` | "waits for the renewal..." | pass |
| renew applies waiting change | src/subscriptions.ts `renew` | "applies a waiting change on renewal..." | pass |
| Types | tsconfig.json | `npm run typecheck` | exit 0 |

## Review

Level: medium, one fresh reviewer. No code defects. Kept as rulings: annual to monthly waits; trial downgrade applies at once. Not verified: code outside this module that changes seats after a downgrade is scheduled.
