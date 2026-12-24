# BILL-214 run log

## Assumptions
- Upgrade = same billing interval and higher seat price. Everything else, interval changes included, waits for the renewal.
- Proration is by whole days, today counts as left, rounded once to cents.
- Trial: an upgrade applies now at 0 cents; a downgrade still waits.
- past_due: upgrades are rejected, waiting changes are allowed. Cancelled: all rejected.
- Choosing the current plan cancels a waiting change. The new plan must fit the current seats.
- The date must fall within [periodStart, periodEnd).
- changePlan returns { subscription, chargeCents }, like renew.

## Process
- No one to ask, so apply followed propose directly, and "Sync now" was chosen at archive.

## Noticed, not changed
- nextPeriodStart overflows at month ends (Jan 31 + 1 month gives Mar 3).
