# RUNLOG: BILL-214 change plan mid-period

## Result
- `npm test`: 27 tests pass (5 existing, 22 new).
- `npm run typecheck`: passes.

## Files changed
- `src/subscriptions.ts`: `pendingPlanId` field, `ChangeResult` type, `changePlan`, `renew` applies pending plan.
- `tests/change-plan.test.ts`: new file with the 22 new tests.
- `TICKET.md` not touched.

## Assumptions
- Same plan with a pending change cancels it; this path skips the seat check (the current plan is assumed to fit the seats).
- Order of checks follows the ticket: unknown_plan, not_allowed (cancelled or past_due), same_plan (current without pending, or the already-pending plan), too_many_seats.
- A plan with equal price on the same interval is a scheduled change, as the ticket says "lower or equal".
- Proration counts unused days as `daysBetween(today, periodEnd)` and period days as `daysBetween(periodStart, periodEnd)`. Rounding is half up, done in integer arithmetic.
- `today` is not validated against the period; the caller is trusted.
- Trial changes are immediate and free, but the seat limit still applies.
- `past_due` is treated like `cancelled` for changes (not_allowed), as the ticket lists both.
- `renew` with a pending plan does not re-check the seat limit of the pending plan.
- If a current plan id is unknown, `changePlan` throws (same as `periodCharge` and `renew`); the ticket defines no result for that case.
