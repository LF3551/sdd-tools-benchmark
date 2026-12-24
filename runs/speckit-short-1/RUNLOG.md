# RUNLOG: BILL-214

## Assumptions

1. Upgrade = same or higher price per seat per year (month x 12). Cheaper per year waits for renewal.
2. Annual to monthly always waits for renewal (the year is paid for), even if dearer per year.
3. Monthly to annual upgrade keeps the current period, charges the prorated difference of one
   twelfth of the annual price; annual billing starts at renewal.
4. Proration counts the day of the change, rounds once on the total; the period end is exclusive.
5. Period length is read from its dates (over 31 days = year).
6. Trials switch at once for 0; past_due and cancelled are rejected.
7. Seats must fit the new plan, at change time and again at renewal.
8. Picking the current plan drops a waiting change; otherwise it is an error.
9. No extension hooks exist (`.specify/extensions.yml` is absent); no git branch or commit was made.

## Found, not changed

- `nextPeriodStart('2026-01-31', 'month')` returns `2026-03-03` (month-end overflow).
