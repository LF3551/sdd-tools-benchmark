# Run log: BILL-214

OpenSpec flow: propose, apply, archive (change `add-plan-change`, archived 2026-12-24).

## Decisions and assumptions

- The task asked for all three steps, so apply started right after propose without a separate review of the plan.
- At archive, "Sync now" (the recommended option) was chosen for the new main spec.
- `today` is assumed to lie inside the current period; it is not validated.
- A current `planId` that is not in `plans` is refused as `unknown_plan`.
- The seat check also applies when cancelling a pending change: more seats than the current plan allows gives `too_many_seats`.
- `renew` applies a pending plan without re-checking seats (the ticket defines no rule), and throws if the pending plan is unknown.
- Not changed: `nextPeriodStart` overflows at month end (2026-01-31 plus one month gives 2026-03-03). Existing behaviour, outside this ticket.
