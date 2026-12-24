# Research: Change Plan

No NEEDS CLARIFICATION items remained. Decisions:

## Exact half-up rounding
- **Decision**: with integers `n = (new - old) x seats x unusedDays` and `d = periodDays`,
  charge = `floor((2n + d) / 2d)`.
- **Rationale**: only integers are involved until one final division, so a half cent always
  rounds up. `n` is positive for upgrades and far below the safe integer limit.
- **Alternatives considered**: `Math.round(diff * seats * (unused / total))` (floating error can
  move a half-cent case down); a decimal library (new dependency).

## Day counting
- **Decision**: `unusedDays = daysBetween(today, periodEnd)`,
  `periodDays = daysBetween(periodStart, periodEnd)`.
- **Rationale**: `periodEnd` is the first day of the next period, so the first difference already
  includes today.
- **Alternatives considered**: adding one day (would double count).

## Missing current or pending plan
- **Decision**: throw `Unknown plan`, through one shared `requirePlan` helper also used by
  `periodCharge` and `renew`.
- **Rationale**: data-integrity error, matching existing behaviour; `unknown_plan` refers to the
  requested plan.
- **Alternatives considered**: returning `unknown_plan` (would hide corrupt data).

## Check order
- **Decision**: guard clauses in the order `unknown_plan`, `not_allowed`, `same_plan`,
  `too_many_seats`, before any branch that changes something.
- **Rationale**: the seat rule then covers immediate, scheduled, trial and cancel paths at once.
- **Alternatives considered**: per-branch seat checks (duplication).
