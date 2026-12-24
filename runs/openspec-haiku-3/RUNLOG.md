# RUNLOG: BILL-214 change plan mid-period

## Flow

1. openspec-propose: change `change-plan-mid-period` created with proposal, specs, design, tasks.
2. openspec-apply-change: 8 of 8 tasks done, `npm test` and `npm run typecheck` pass.
3. openspec-archive-change: sync run inline (new main spec), change moved to
   `openspec/changes/archive/2026-12-24-change-plan-mid-period`.

## Assumptions

- Capability name is `subscription-plan-change` (no existing specs in the project, so a new capability).
- An upgrade is a strictly higher price per seat on the same interval. Equal price on the same interval is scheduled like a downgrade.
- Refusal order follows the ticket. Inside `same_plan`, the pending-plan check runs before the current-plan check, so the pending plan is refused and the current plan cancels a pending change.
- Cancelling a pending change does not run the seat check, since the current plan already holds the seats.
- The seat check runs for scheduled changes and trials as well as immediate upgrades, per the ticket.
- Proration uses integer arithmetic for round-half-up: `floor((2n + d) / (2d))`. Unused days are `daysBetween(today, periodEnd)`, which counts today.
- `today` is trusted to lie inside the current period. No runtime check was added.
- `renew` uses `pendingPlanId ?? planId`. Past-due subscriptions renew as before (the ticket does not change renewal rules for them).
- A subscription whose current plan is unknown throws, the same as `renew` and `periodCharge`.
- Spec example for the first-day upgrade uses 3 seats, not 4. Starter allows at most 3 seats, so the original example would have been refused. The corrected example is 3 × 1500 = 4500 cents.
- Main spec `subscription-plan-change` was created from the delta: the `## ADDED Requirements` header became `## Requirements`, and the Purpose was copied verbatim.
- Archive target date is 2026-12-24, the current date from the environment.
- All code was written in one pass and the tasks were checked off after the tests passed. Tests were not written before the code.

## Results

- `npm test`: 24 tests pass (5 original, 19 new).
- `npm run typecheck`: passes.
- `openspec validate --changes --strict` and `openspec validate --specs`: pass.
