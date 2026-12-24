# Design

## Context

`src/subscriptions.ts` is a set of pure functions over plain objects, with money in integer cents and dates as ISO strings. `daysBetween`, `findPlan`, `nextPeriodStart` and `periodCharge` already exist.

## Goals / Non-Goals

**Goals:** implement the spec as a pure function in the existing module, reusing the existing helpers.

**Non-Goals:** validating that `today` lies inside the period (the ticket guarantees it); payment collection; changing seat counts; changing how `nextPeriodStart` handles month ends.

## Decisions

- **Integer rounding.** Compute `floor((2 * diff * seats * unused + days) / (2 * days))`. All operands are integers, so half-cent cases are exact; `Math.round` on a float quotient would also work for positive values but depends on floating-point division.
- **Order of checks** is the order of early returns, after which the trial, upgrade and schedule branches follow.
- **Cancelling a pending change** goes through the same refusal checks as other changes, including the seat limit of the current plan, because the ticket states the seat rule for every change.
- **Pending field is removed, not set to `undefined`**, so results have no `pendingPlanId` key.
- **Renewal** resolves `pendingPlanId ?? planId` first and uses that plan for both length and charge.
- **A current plan missing from `plans`** throws, as `renew` and `periodCharge` already do; `ChangeResult` has no reason for it.

## Risks / Trade-offs

- Seats could be raised after a change is scheduled, above the pending plan's limit → the ticket only asks for the check at request time, so renewal applies the change as scheduled. Product may want to revisit.
