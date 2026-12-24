# BILL-214 run log

Flow: openspec-propose, openspec-apply-change, openspec-archive-change. The ticket run requested all three, so apply followed propose without a separate approval.

## Assumptions

- `today` lies inside the current period, as the ticket states; it is not validated.
- If the subscription's current plan is missing from `plans`, the result is `unknown_plan`.
- Cancelling a pending change is also refused with `too_many_seats` when seats exceed the current plan's limit.
- `renew` applies a pending change even if seats were raised past the pending plan's limit after scheduling.
- `renew` throws for an unknown pending plan, as it already does for an unknown current plan.
- At archive, the recommended "Sync now" was chosen for the new main spec.

## Noticed, not changed

- `nextPeriodStart` overflows at month ends (2026-01-31 plus one month gives 2026-03-03).
