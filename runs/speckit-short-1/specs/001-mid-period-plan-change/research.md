# Research: Mid-Period Plan Change

No NEEDS CLARIFICATION items; there are no new dependencies or integrations.

## Upgrade or downgrade

- Decision: compare `priceCents * periodsPerYear` (month 12, year 1). Lower yearly cost, or a move
  from annual to monthly, is a downgrade; everything else is an upgrade.
- Rationale: raw prices of monthly and annual plans are not comparable. Leaving annual billing
  mid-year would charge for time already paid.
- Alternatives: compare `priceCents` (wrong across intervals); a tier field on `Plan` (changes the
  data model); defer every interval change (delays real upgrades).

## Proration across intervals

- Decision: express both prices for the length of the current period and keep the period.
- Rationale: one formula, never negative, no refund or credit handling.
- Alternatives: restart the period at the change date (needs unused-time credit that can exceed the
  new price, which would be a refund).

## Length of the current period

- Decision: derive it from the dates: more than 31 days is a year, otherwise a month.
- Rationale: after a monthly-to-annual upgrade `planId` no longer tells the period length.
- Alternatives: store the interval on the subscription (extra field to keep in step).

## Rounding

- Decision: keep an integer numerator and apply `Math.round` once to the total.

## Date validation

- Decision: require `YYYY-MM-DD` that survives a parse round trip; outside trials require
  `periodStart <= today < periodEnd`.

## Found, not changed

- `nextPeriodStart('2026-01-31', 'month')` overflows to `2026-03-03`. Out of scope (Principle V).
