# Design

## Context

`src/subscriptions.ts` already has the building blocks: `findPlan`, `daysBetween` (whole UTC days), `nextPeriodStart`,
`periodCharge` and `renew`. `renew` returns a new object and never mutates its input. Money is integer cents. See
proposal.md for the motivation and specs/subscription-plan-change/spec.md for the rules.

## Goals / Non-Goals

**Goals:**
- One pure function, `changePlan`, that decides every outcome in the spec and returns a new subscription.
- `renew` applies a pending plan without a second code path for the period dates.

**Non-Goals:**
- No persistence, payment capture, invoices or notifications. The caller stores the returned subscription and charges
  `chargeCents`.
- No validation of `today` against the period. The caller is trusted to pass a date inside the current period.

## Decisions

**Decision checks run in the order the spec gives.** `changePlan` checks `unknown_plan`, then `not_allowed`, then
`same_plan`, then `too_many_seats`. Inside `same_plan`, the pending plan check comes first, so asking for the pending
plan is refused, while asking for the current plan with a pending change cancels it. Alternative: separate helper
functions per refusal. Rejected: the order matters for the result and is easier to read in one place.

**Proration in integer arithmetic.** The charge is
`numerator = (newPrice − oldPrice) × seats × unusedDays`, `denominator = periodDays`, and the result is
`Math.floor((2 × numerator + denominator) / (2 × denominator))`. This rounds half up for positive values and avoids
floating point. `unusedDays = daysBetween(today, periodEnd)`, which counts today. `periodDays = daysBetween(periodStart,
periodEnd)`. Alternative: `Math.round` on a float. Rejected: `Math.round` rounds negative halves toward +∞, and float
division can land just below a half cent.

**Upgrade test.** A change is an immediate upgrade only when the interval is the same and the new price per seat is
strictly higher. Equal or lower prices, and any interval switch, are scheduled. Trials bypass the test and apply
immediately at charge 0.

**Pending state is a single optional field.** `pendingPlanId` is set for a scheduled change, removed for an immediate
change or a cancel, and removed by `renew`. Alternative: a separate pending object with date and reason. Rejected: the
ticket asks for one optional field, and nothing else needs the extra data.

**Renewal uses the pending plan's interval.** `renew` picks the plan as `pendingPlanId ?? planId`, and computes
`periodEnd` with `nextPeriodStart(periodEnd, plan.interval)`. The charge is `periodCharge` on the renewed subscription,
which already uses the new `planId`. Existing renewal behaviour is kept when no pending plan is set.

**Refusal results carry no subscription.** The `ok: false` branch of `ChangeResult` has only `reason`, so callers
cannot accidentally store a partly changed subscription.

## Risks / Trade-offs

- [Date arithmetic depends on UTC ISO dates] → `daysBetween` and `nextPeriodStart` already work in UTC; tests use
  month-end and year-end dates.
- [A caller passes a `today` outside the period] → the proration could give a value above the full difference or below
  zero. Mitigation: documented as a caller contract in Non-Goals; no runtime check is added, as the ticket does not ask
  for one.
- [Existing `renew` tests use subscriptions with no pending plan] → the fallback to `planId` keeps them unchanged.

## Migration Plan

None. The new field is optional, so stored subscriptions without it keep working. Rollback is removing the function and
the field.

## Open Questions

None.
