# Research: Mid-Period Plan Change

No NEEDS CLARIFICATION items remain: the ticket fixes every rule, and the stack is fixed.

## Proration arithmetic

- **Decision**: `charge = roundHalfUp(delta * seats * unusedDays / periodDays)` computed with integers,
  where `delta = newPricePerSeat - oldPricePerSeat` (cents), `unusedDays = daysBetween(today, periodEnd)`
  (includes today), `periodDays = daysBetween(periodStart, periodEnd)`.
- **Rationale**: Integer math avoids float drift (constitution II). Rounding half up on a non-negative
  integer quotient is `Math.floor((2 * n + d) / (2 * d))`, which is exact for safe integers.
- **Alternatives considered**: `Math.round` on floats (rejected: float error, and it rounds half toward +infinity
  for negatives, which is not needed here because the delta is positive for upgrades).

## Unused days

- **Decision**: `unusedDays = daysBetween(today, periodEnd)`. On the first day of a 31-day period this is 31,
  so a change on day one costs the full difference. Ticket says "Unused days include today", which this matches.
- **Rationale**: Reuses the existing `daysBetween` helper.
- **Alternatives considered**: `periodEnd - today - 1` (rejected: would make the first day cost 30 days).

## Period length for renewal with a pending change

- **Decision**: The renewed period uses `nextPeriodStart(periodEnd, pendingPlan.interval)`, which the existing helper already supports.
- **Rationale**: Matches the ticket rule that the period length follows the pending plan's interval.

## Plan price comparison

- **Decision**: "Higher price per seat" compares `priceCents` of the two plans directly; "same interval"
  compares `interval`. Lower-or-equal price is a downgrade (scheduled).
- **Rationale**: The ticket defines these exactly.
