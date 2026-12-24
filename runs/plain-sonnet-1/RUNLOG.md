# BILL-214 run log

## Assumptions

- Cancelling a pending change is also subject to the seat limit: if the subscription has more seats than the current
  plan allows, the call returns `too_many_seats`. The ticket applies the limit to every change and does not name this case.
- `today` is inside the current period, as the ticket states. It is not validated.
- A current plan that is missing from `plans` is broken data: `changePlan` throws, as `renew` does. The ticket's
  `unknown_plan` is used for the requested plan only. Trials and cancelling a pending change do not look up the current plan.
- `renew` also throws if the pending plan is missing from `plans`. It does not check seats again.

## Noticed, not changed

- `nextPeriodStart` overflows at month ends (`2026-01-31` plus one month gives `2026-03-03`). This predates the ticket.
