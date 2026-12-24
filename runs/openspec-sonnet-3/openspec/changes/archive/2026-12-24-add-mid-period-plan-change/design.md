# Design

## Context

`src/subscriptions.ts` is a pure module: functions take a subscription and a plan list and return new objects. Money is integer cents, dates are UTC ISO strings, `periodEnd` is the first day of the next period.

## Goals / Non-Goals

**Goals:** satisfy specs/subscription-plan-changes with a pure `changePlan` and a small extension of `renew`.

**Non-Goals:** collecting payment, persistence, validating that `today` lies in the period (guaranteed by the caller), changing seats, changing period date arithmetic.

## Decisions

- **Integer rounding.** Charge is `floor((2*n + d) / (2*d))` with `n = diff * seats * unusedDays`, `d = periodDays`, so half-up needs no floating-point judgement. Alternative: `Math.round(n / d)`, also workable but relies on float division.
- **Unused days** are `daysBetween(today, periodEnd)`; since `periodEnd` is exclusive this includes today.
- **Check order** is expressed as sequential early returns matching the required precedence.
- **Cancelling a pending change** is treated as a change to the current plan, so the seat check applies to it too. Alternative: skip it; rejected because the ticket states the seat rule without exception.
- **Current plan missing from the list** returns `unknown_plan`, keeping the function non-throwing.
- **Pending plan missing at renewal** throws, as `renew` already does for an unknown plan.

## Risks / Trade-offs

- [Seats may grow after a change is scheduled, exceeding the pending plan's limit] -> The ticket requires renewal to apply the pending change; seat changes are outside this module today.
