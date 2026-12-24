# BILL-214: assumptions

- Upgrade means a higher price per seat with the same interval. Equal or lower price waits for renewal.
- Any change of interval (month/year) waits for renewal: the ticket does not say how to prorate across intervals.
- Proration counts whole days, today included, and rounds to the nearest cent.
- `today` must be a date (YYYY-MM-DD) inside the current period; after `periodEnd`, renew first.
- Trial: any change applies at once, free.
- `past_due`: upgrades are refused, downgrades can be scheduled. `cancelled`: all changes are refused.
- A plan with fewer seats than the subscription uses is refused.
- Asking for the current plan drops a waiting change.
- `changePlan` returns `{ subscription, chargeCents }` and does not modify its input.
- Not changed: `nextPeriodStart` overflows at month end (2026-01-31 + 1 month gives 2026-03-03).
