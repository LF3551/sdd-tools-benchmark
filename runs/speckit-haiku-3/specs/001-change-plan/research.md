# Research: Mid-Period Plan Change (BILL-214)

No NEEDS CLARIFICATION markers remained after specify. The decisions below resolve the points the
ticket left open.

## Decision 1: Rounding of prorated charges

- **Decision**: round half up to the nearest cent using integer arithmetic:
  `Math.floor((2 * num + den) / (2 * den))` with `num = diff * seats * unusedDays` and `den = daysInPeriod`.
- **Rationale**: the ticket fixes "nearest cent, half up". Integer operands avoid binary floating-point
  errors such as 0.1 + 0.2 and make the half-cent case exact.
- **Alternatives considered**: `Math.round(x)` on a float quotient (rejected: `Math.round` rounds
  half toward +infinity on floats that already carry error; a half-cent case may land on the wrong side);
  a decimal library (rejected: new dependency, forbidden by the stack constraint).

## Decision 2: Unused days and period length

- **Decision**: `unusedDays = daysBetween(today, periodEnd)`, `daysInPeriod = daysBetween(periodStart, periodEnd)`.
- **Rationale**: the ticket says unused days include today, so a change on the first day costs the full
  difference (`unusedDays === daysInPeriod`). `daysBetween` already exists in the module.
- **Alternatives considered**: `daysBetween(today, periodEnd) + 1` (rejected: would charge more than the full
  difference on day one); a clock-based "now" (rejected: forbidden, tests must be deterministic).

## Decision 3: Upgrade versus schedule

- **Decision**: an upgrade is a move to a plan on the same interval with a strictly higher `priceCents`.
  Everything else that is not a trial change is scheduled.
- **Rationale**: matches "higher price per seat on the same billing interval" and "lower or equal ... is scheduled".
  Equal price is scheduled because "never refunded" and "scheduled" both apply to equal-price moves.
- **Alternatives considered**: comparing total price per period (rejected: the ticket says per seat, and
  an annual plan's total is not comparable with a monthly total).

## Decision 4: Same-plan with pending change

- **Decision**: asking for the current plan while a change is pending cancels the pending change (success, charge 0).
- **Rationale**: stated explicitly in the ticket.
- **Alternatives considered**: refuse with `same_plan` (rejected: contradicts the ticket).

## Decision 5: Where the refusal order lives

- **Decision**: one private helper returns the first refusal in the order `unknown_plan`, `not_allowed`,
  `same_plan`, `too_many_seats`; `changePlan` calls it before classification.
- **Rationale**: keeps the precedence in one place, easy to test.
