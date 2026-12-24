# BILL-214 run log

## Assumptions

- Upgrade means a higher price per seat per year (monthly price x 12). An equal or lower price is a downgrade.
- Monthly to annual upgrade: a new annual period starts today; charge = new price less the unused part of the month.
- Annual to monthly always waits for the renewal, even at a higher rate. An immediate switch would mix period lengths. Product should confirm: the ticket says upgrades apply right away.
- Trials change at once and free, downgrades included (nothing is paid yet).
- `cancelled` and `past_due` subscriptions cannot change plan.
- `today` must be YYYY-MM-DD with `periodStart <= today < periodEnd`.
- Too many seats for the target plan is an error, when asked and at renewal.
- Choosing the current plan drops a waiting change; without one it is an error.
- The prorated charge is rounded once, to the nearest cent.
- `changePlan` returns `{ subscription, chargeCents }`; the waiting change is `pendingPlanId`.

## Process

- BMad setup used the defaults. `_bmad/` and `_bmad-output/` are left uncommitted.
- The build workflow does not allow edits on `main`, so the work is on branch `bill-214-change-plan`.
- Review level medium, one fresh reviewer: no code defects; the two ticket differences above (annual to monthly, trial downgrade) are kept.

## Seen, not changed

- `nextPeriodStart` overflows at month end (2026-01-31 plus one month gives 2026-03-03).
