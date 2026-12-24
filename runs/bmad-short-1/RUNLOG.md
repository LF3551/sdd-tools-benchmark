# BILL-214 run log

Assumptions (nobody was available to confirm them):

1. Upgrade means a higher price per seat per year (monthly price x 12).
2. Annual to monthly always waits for the renewal, even to a dearer tier, because the unused annual credit can exceed one month and we do not refund. This narrows "upgrades apply right away"; the ticket owner should confirm it.
3. Monthly to dearer annual starts a new period today and credits the unused part of the month.
4. Monthly to annual of the same tier is cheaper per year, so it waits.
5. Proration is by whole days; `today` counts as unused; one rounding to the nearest cent.
6. Trial: an upgrade applies at once and charges nothing. Past due: an upgrade is refused.
7. Asking for the current plan cancels a waiting change. A plan too small for the seats is refused.
8. `changePlan` returns `{ subscription, chargeCents }`, like `renew`.
9. BMad: setup used the default answers. HOME pointed to a temporary folder in the project, so global skills were not read.
10. BMad does not build on `main` without consent, so the work is on branch `bill-214-change-plan`.

Known, not changed: `nextPeriodStart` overflows at month end (2026-01-31 plus a month gives 2026-03-03). This predates the ticket.
