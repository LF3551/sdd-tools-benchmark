# RUNLOG: BILL-214 change plan

## Result
- `changePlan` added to `src/subscriptions.ts`, `pendingPlanId` added to `Subscription`, `renew` applies a pending change.
- Tests in `tests/change-plan.test.ts`. `npm test` and `npm run typecheck` pass.

## Assumptions
- "Price per seat" comparison uses `priceCents` only; a different plan with an equal price on the same interval is a downgrade (scheduled).
- The "cancel pending change" path (asking for the current plan) does not run the seat check, since the subscription already sits on that plan.
- A subscription whose current plan id is not in `plans` makes `changePlan` throw, the same way `renew` already does.
- `renew` with a pending plan checks no seat limit; the change was already validated when it was scheduled and there is no seat-change API.
- Proration uses `daysBetween(today, periodEnd)` for unused days and `daysBetween(periodStart, periodEnd)` for the period length. `today` is not checked to lie inside the period.
- A trial change clears `pendingPlanId` defensively; a trial never has one in practice.
- Rounding for the prorated charge is integer arithmetic, half up.
