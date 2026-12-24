# BILL-214 run log

## Assumptions

1. `today` lies inside the current period, as the ticket states; `changePlan` does not validate it.
2. A `sub.planId` that is missing from `plans` is broken data: `changePlan` throws, as `renew` and
   `periodCharge` do. `unknown_plan` refers to `newPlanId`. The refusals are checked first.
3. Cancelling a pending change (asking for the current plan) is subject to the seat limit like any other
   change, so it returns `too_many_seats` if the seats exceed the current plan's `maxSeats`.
4. `renew` does not re-check the seat limit of a pending plan. The ticket has no refusal path for renewal.
   If seats can grow after a downgrade is scheduled, product should decide what happens.
5. `renew` keeps its existing behavior for `past_due` (it renews, and now applies a pending change).

## Noticed, not changed

- `nextPeriodStart` overflows at month ends (`2026-01-31` plus one month gives `2026-03-03`). This predates
  the ticket and also affects the length of periods used for proration.
