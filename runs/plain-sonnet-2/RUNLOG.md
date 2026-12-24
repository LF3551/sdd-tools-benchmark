# Run log: BILL-214

## Assumptions
- `today` is inside the current period, as the ticket states. `changePlan` does not validate it.
- A current plan (`sub.planId`) missing from `plans` is also reported as `unknown_plan`.
- Cancelling a pending change goes through the seat check too: if seats exceed the current plan's limit, the result is `too_many_seats`.
- `renew` does not re-check the seat limit of a pending plan. The module has no way to change seats; a caller that does so must check it.
- `renew` behaviour for `past_due` is unchanged, and it applies a pending change there as well.

## Noticed, not changed
- `nextPeriodStart` overflows at month ends (2026-01-31 plus one month gives 2026-03-03). This predates the ticket.
