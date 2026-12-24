# Design

## Context

`src/subscriptions.ts` is a pure module. It exposes `findPlan`, `daysBetween`, `nextPeriodStart`, `periodCharge`
and `renew`. Money is in integer cents and dates are ISO strings in UTC. `Subscription` has no pending state.
See `specs/subscription-plan-change/spec.md` for the required behaviour.

## Goals / Non-Goals

**Goals:**
- Implement `changePlan` and the `ChangeResult` type exactly as in the ticket.
- Keep the module pure: no I/O, no clock access. `today` is passed in.
- Make `renew` apply a pending change.

**Non-Goals:**
- Persistence, payments, invoices, or proration of seat changes.
- Changing the number of seats.
- Handling a `today` outside the current period beyond clamping (see Decisions).

## Decisions

**Single function with a classification step.** `changePlan` first checks refusals in the required order
(`unknown_plan`, `not_allowed`, `same_plan`, `too_many_seats`), then classifies the change as trial, upgrade, or
scheduled. Alternative considered: separate functions per case. Rejected: the refusal order is shared logic and is
easier to verify in one place.

**Classification rules.**
- Trial (`status === 'trialing'`): immediate, charge 0, planId replaced, no pending field.
- Upgrade: same interval and new `priceCents` strictly greater than the current plan's `priceCents`. Immediate.
- Otherwise (lower or equal price, or interval differs): scheduled with `pendingPlanId`.

**Same-plan handling.** The pending plan is compared first: asking for `pendingPlanId` is `same_plan`. Asking for the
current plan is `same_plan` unless a change is pending, in which case it cancels the pending change (success, charge 0,
`effective: 'now'`, `pendingPlanId` removed). Since this cancel path is successful, the `same_plan` check for the
current plan is skipped when a pending change exists.

**Proration with integer arithmetic.** The charge is computed as
`floor((2 × num + den) / (2 × den))` where `num = (new − old) × seats × unusedDays` and `den = periodDays`. This is
round-half-up on exact integers, with no floating-point rounding error. `periodDays = daysBetween(periodStart, periodEnd)`
and `unusedDays = daysBetween(today, periodEnd)`. Unused days include today, so a change on the first day costs the full
difference. `unusedDays` is clamped to `[0, periodDays]` so a `today` outside the period cannot produce a negative or
oversized charge. This clamp is an assumption; the ticket does not cover it.

**Immutability.** The function builds a new object with spread and never writes to the input. The `pendingPlanId`
key is removed with a destructuring copy, not with `delete` on a shared object.

**Renewal.** `renew` looks up the pending plan when `pendingPlanId` is set, uses its interval for the period length, charges
its price × seats, and drops `pendingPlanId`. An unknown pending plan throws, like an unknown current plan does today.
The existing `renew` is otherwise unchanged.

**Trial with pending.** Not possible by construction: trial changes never set `pendingPlanId`. A trialing subscription
that somehow has one is renewed the same way the existing trial logic handles status (status becomes `active`).

## Risks / Trade-offs

- [Ambiguous "same price per seat" across different plans] → Treated as a downgrade (scheduled), as the ticket says
  "lower or equal".
- [Clamping `unusedDays` hides a bad `today` input] → Covered by a test; callers should pass a date inside the period.
- [Tests depend on day counts of specific months] → Tests use fixed dates in March and April 2026.

## Migration Plan

None. The `pendingPlanId` field is optional, so existing subscription objects remain valid. Rollback is removing the
function and the field.

## Open Questions

None.
