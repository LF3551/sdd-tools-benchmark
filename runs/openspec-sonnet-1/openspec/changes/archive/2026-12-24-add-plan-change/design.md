# Design

## Context

`src/subscriptions.ts` is a set of pure functions over plain objects, with integer cents and ISO UTC dates. `renew` derives plan, period length and charge from `sub.planId`.

## Goals / Non-Goals

**Goals:** add the change operation as another pure function; keep money exact.

**Non-Goals:** validating that `today` lies in the period; persistence or payment collection; changing seat counts; fixing month-end overflow in `nextPeriodStart`.

## Decisions

- **Integer half-up rounding:** `floor((2·n + d) / (2·d))` with `n = diff × seats × unused` and `d = period days`. `n ≥ 0`, so this is half up with no floating-point error; `Math.round(n / d)` was the alternative and depends on the quotient's binary value.
- **Renewal reads the pending plan first:** `renew` resolves `pendingPlanId ?? planId`, writes it to `planId`, and deletes `pendingPlanId`, so period length and charge follow from one value.
- **Pending field is removed, not set to `undefined`,** so "no `pendingPlanId`" holds for key checks and serialisation.
- **Current plan missing from `plans`:** reported as `unknown_plan`, since no price comparison is possible. Throwing was the alternative; the result type already has a fitting reason.
- **Cancelling a pending change is also seat-checked:** the seat rule is applied to the requested plan in every successful path, including when it is the current plan.

## Risks / Trade-offs

- [Seats grow after a change is scheduled] → the ticket defines no check at renewal; `renew` applies the pending plan as is.
- [`today` outside the period gives a wrong charge] → the caller guarantees it per the ticket.
