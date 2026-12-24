# Research: Mid-Period Plan Change

There were no NEEDS CLARIFICATION items in the Technical Context. Decisions below.

## Half-up rounding

- **Decision**: `Math.round((diffCents * seats * unusedDays) / periodDays)`.
- **Rationale**: the value is positive, so `Math.round` is half up. Numerator and denominator are
  exact integers, so an exact half is represented exactly, and period lengths (at most 366) keep
  non-halves far from the boundary at realistic amounts. Rounding happens once, on the total.
- **Alternatives**: integer arithmetic with `floor((2n + d) / 2d)` (no practical gain, harder to
  read); rounding per seat (wrong: compounds the error).

## Day counting

- **Decision**: unused = `daysBetween(today, periodEnd)`, total = `daysBetween(periodStart, periodEnd)`.
- **Rationale**: `periodEnd` is the first day of the next period, so this includes today.
- **Alternatives**: a fixed 30-day month (contradicts the rule).

## Where renewal applies the pending plan

- **Decision**: `renew` picks `pendingPlanId ?? planId` before looking up the plan.
- **Rationale**: period length and charge then follow automatically from one place.
- **Alternatives**: a separate apply step before `renew` (callers could forget it).

## Refusals versus exceptions

- **Decision**: the four reasons are returned; a current plan missing from the catalogue throws
  `Unknown plan: <id>`, like `renew` and `periodCharge` do.
- **Rationale**: `unknown_plan` refers to what the customer asked for; a broken record is a bug.
- **Alternatives**: returning `unknown_plan` for the current plan (hides corrupt data).

## Precondition on `today`

- **Decision**: not validated.
- **Rationale**: the request defines it as inside the current period and provides no refusal reason
  for anything else.
- **Alternatives**: throwing on out-of-range dates (behaviour nobody asked for).
