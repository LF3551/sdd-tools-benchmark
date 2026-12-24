# Research: Mid-Period Plan Change

The Technical Context has no open unknowns. Decisions taken for the design:

## Rounding half up

- **Decision**: with `n = priceDiff * seats * unusedDays` and `d = periodDays`, the charge is
  `Math.floor((2 * n + d) / (2 * d))`.
- **Rationale**: inputs are non-negative integers, so the result is exact half-up with no
  intermediate fraction.
- **Alternatives considered**: `Math.round((diff * seats * unused) / days)` (correct for these
  magnitudes but relies on floating-point division); a decimal library (new dependency).

## Day counting

- **Decision**: unused = `daysBetween(today, periodEnd)`, total = `daysBetween(periodStart, periodEnd)`.
- **Rationale**: `periodEnd` is the first day of the next period, so this includes today.
- **Alternatives considered**: a fixed 30-day month (contradicts the ticket).

## Missing current or pending plan

- **Decision**: throw `Error("Unknown plan: <id>")`.
- **Rationale**: matches `periodCharge` and `renew`; `unknown_plan` is about the requested plan.
- **Alternatives considered**: returning `unknown_plan` (would hide broken data).

## Removing the pending field

- **Decision**: delete the property on the copy.
- **Rationale**: the ticket says the result has no `pendingPlanId`; `renew` already deletes
  `trialEnd` this way.
- **Alternatives considered**: setting `undefined` (leaves the key present).

## Seat limit when cancelling a pending change

- **Decision**: apply it.
- **Rationale**: cancelling is an immediate change and the rule covers immediate changes.
- **Alternatives considered**: exempting cancellation (not stated by the ticket).
