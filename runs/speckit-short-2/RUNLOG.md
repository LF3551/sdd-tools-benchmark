# BILL-214 run log

Flow: constitution, specify, plan, tasks, implement, converge (2 rounds).
Converge 1: one finding (findPlan had no doc comment, Constitution I), task T011 added and done.
Converge 2: Converged. No extension hooks are configured (.specify/extensions.yml is absent).

## Assumptions

- Upgrade = higher price per seat per month (annual / 12), so team-month to team-year waits.
- Annual to monthly always waits (no refund, no lost prepaid time), except during a trial.
- Monthly to annual upgrade starts a new year today, less the unused part of the month.
- Proration uses whole days, counts today, and rounds once.
- Trial: upgrades apply at once for free; downgrades wait.
- Past due: immediate upgrades rejected, waiting changes allowed. Cancelled: rejected.
- Asking for the current plan withdraws a waiting change; with nothing waiting it is an error.
- today must be a real YYYY-MM-DD date with periodStart <= today < periodEnd.
- The function returns { subscription, chargeCents }; collecting the money is the caller's job.
- Not changed: existing month-end overflow in nextPeriodStart (31 January + 1 month = 3 March).

## Other

- .gitignore gained node_modules (the link), dist/, *.log, .env* (speckit-implement ignore check).
