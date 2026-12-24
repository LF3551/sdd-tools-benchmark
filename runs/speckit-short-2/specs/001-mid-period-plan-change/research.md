# Research: Mid-Period Plan Change

No unknowns remained in the Technical Context. The decisions below resolve the business questions
the ticket leaves open. No research agents were dispatched: the codebase is one small file.

## R1. What is an upgrade

- **Decision**: higher price per seat per month (`priceCents`, divided by 12 for annual plans) and
  billing length not shorter.
- **Rationale**: raw `priceCents` would call every monthly-to-annual move an upgrade, even to a
  cheaper tier rate.
- **Alternatives considered**: raw period price (wrong across intervals); an explicit plan rank
  field (changes the `Plan` shape for data we can derive).

## R2. Annual to monthly

- **Decision**: always waits for renewal (except in a trial).
- **Rationale**: applying now would forfeit prepaid months or need a refund.
- **Alternatives considered**: prorating the monthly price over the rest of the year (invents a
  pricing rule); converting unused value to account credit (no credit concept exists).

## R3. Monthly to annual upgrade

- **Decision**: new annual period from `today`; charge annual total less unused monthly value.
- **Rationale**: the customer gets the plan at once and pays a full year from that day.
- **Alternatives considered**: keeping the monthly period end and charging a monthly-equivalent
  difference (the annual discount would apply without an annual commitment).

## R4. Proration

- **Decision**: whole days via `daysBetween`; remaining = `today` to `periodEnd`; one `Math.round`
  on an integer numerator divided by the period length.
- **Rationale**: exact and reproducible; on the first day the full difference is charged.
- **Alternatives considered**: rounding old and new values separately (can differ by one cent).

## R5. Representing a waiting change

- **Decision**: optional `pendingPlanId` on `Subscription`.
- **Rationale**: it travels with the record and existing data stays valid.
- **Alternatives considered**: a separate change record or queue (only the latest request counts).

## R6. Status rules

- **Decision**: cancelled rejects; past due rejects only immediate upgrades; trial upgrades are free
  and immediate, trial downgrades wait.
- **Rationale**: do not bill more on top of an unpaid balance; nothing is paid during a trial.

## R7. Date validation

- **Decision**: require `YYYY-MM-DD` that survives a round trip through `Date`, within
  `periodStart <= today < periodEnd`.
- **Rationale**: `Date` silently rolls over days such as 30 February.
