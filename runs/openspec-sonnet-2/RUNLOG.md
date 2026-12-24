# RUNLOG: BILL-214

## Process
- OpenSpec flow: propose, apply, archive (CLI 2.4.2). The apply step listed in the task counted as the separate request that `openspec-propose` waits for.
- Archive asked whether to sync the delta spec; nobody could answer, so I took the recommended "Sync now".

## Assumptions
1. Cancelling a pending change follows the seat rule too: if the seats exceed the current plan's limit, it is refused with `too_many_seats`.
2. `renew` applies the pending plan even if the seats now exceed its limit; the ticket checks seats only when the change is requested.
3. `today` is inside the current period, as the ticket says; it is not validated.
4. A current or pending plan missing from `plans` throws `Unknown plan`, as `renew` already did. `unknown_plan` refers only to the requested plan.
5. A successful result never carries a `pendingPlanId` key unless a change is scheduled.

## Noticed, not changed
- `nextPeriodStart` overflows at month ends (2026-01-31 plus one month gives 2026-03-03). This predates the ticket.
