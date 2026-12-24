# BILL-214 assumptions

- Upgrade means a higher price per year (monthly x 12). An equal or lower one is a downgrade and waits.
- Proration is by whole days, the day of the change counts as unused by the old plan; rounded to the nearest cent.
- Monthly to annual upgrade: a new annual period starts today, the unused part of the month is credited.
- Annual to monthly always waits for renewal, even if dearer per year, to avoid a refund or lost paid time.
- Trial: any change applies at once, free. Past due: upgrades are rejected, downgrades are accepted.
- Seats over the new plan's limit, cancelled subscriptions, and upgrades dated outside the period throw.
- Choosing the current plan drops a waiting change; a new change replaces it.
- `changePlan` returns `{ subscription, chargeCents }`; taking the payment is the caller's job.
- Not changed: `nextPeriodStart` overflows at month end (2026-01-31 + 1 month gives 2026-03-03). Outside this ticket.
