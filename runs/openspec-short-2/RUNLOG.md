# BILL-214 run log

## Assumptions

- Upgrade means a higher yearly price per seat (monthly x 12); equal or lower waits for renewal.
- An upgrade keeps the period end, also across intervals, and charges the yearly-rate difference for the time left; the new interval starts at renewal. No credit or refund is ever produced.
- Requesting the current plan withdraws a waiting change; with nothing waiting it is an error.
- A trial switches plan at once, free of charge, in either direction.
- A past due subscription may schedule a downgrade but not upgrade; a cancelled one cannot change.
- A plan with fewer seats than the subscription has is rejected at request time.
- An upgrade must be dated inside the current period (start included, end excluded); the charge is rounded to whole cents.
- `changePlan` returns `{ subscription, chargeCents }`, like `renew`; the caller takes the payment.
- At archive time nobody could answer the sync prompt, so the recommended "Sync now" was taken.

## Noticed, not changed

- `nextPeriodStart` rolls over at month end (2026-01-31 + 1 month gives 2026-03-03).
