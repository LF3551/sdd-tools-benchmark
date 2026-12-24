# Design

## Context

`src/subscriptions.ts` already has `renew`, `periodCharge`, `daysBetween` and `nextPeriodStart`. Money is integer cents and dates are ISO strings in UTC. See proposal.md for the motivation and specs/subscription-plan-change/spec.md for the rules.

## Goals / Non-Goals

**Goals:**
- One pure function, `changePlan`, that returns the new subscription and the charge, with no side effects.
- Proration in integer arithmetic so the rounding rule (half up to the cent) is exact.
- `renew` applies a pending change without a second code path for period dates.

**Non-Goals:**
- Storage, payment capture, or invoices. The function only returns `chargeCents`.
- Seat changes, cancellation, or refunds.
- Checking the pending plan's seat limit again at renewal (seats do not change in this module).

## Decisions

**Check order inside `changePlan`.** Follow the ticket order: unknown plan, then status, then same plan (including the cancel-pending case), then seats. The new plan is looked up first so an unknown id is reported even on a cancelled subscription.

**Upgrade test.** An upgrade is `interval` equal and `new.priceCents > current.priceCents`. Equal price is a downgrade category (scheduled), as the ticket says "lower or equal".

**Proration in integers.** `diff = new.priceCents − old.priceCents`, `unused = daysBetween(today, periodEnd)`, `total = daysBetween(periodStart, periodEnd)`. Charge = `floor((2·diff·seats·unused + total) / (2·total))`, which is round-half-up on non-negative integers and avoids float error. Alternative considered: `Math.round` on a float division. Rejected because `x.5` cases depend on binary floating point.

**Pending change stored as an id.** `pendingPlanId` is the only new state. Scheduled changes never touch `planId`, so reading the current plan stays correct until renewal.

**Renewal.** `renew` resolves the plan as `pendingPlanId ?? planId`, sets `planId` to it, takes the period length from that plan's interval (`nextPeriodStart(periodEnd, plan.interval)`), and deletes `pendingPlanId`. The charge is computed from the updated subscription via `periodCharge`, so it uses the pending plan's price. Existing behaviour is unchanged when no pending plan is set.

**Immutability.** Every branch builds a new object by spreading `sub`. Removing a field uses destructuring, not `delete` on the input.

**Current plan missing from the list.** Throw `Error('Unknown plan: …')`, the same as `renew` and `periodCharge`. It is a data error, not a customer refusal.

## Risks / Trade-offs

- Dates outside the period (for example `today` after `periodEnd`) give a negative or oversized `unused`. → The function trusts the caller; the spec says `today` is inside the period. A guard is not added to keep the rules as written.
- Pending plan with a seat limit below the current seats cannot happen through `changePlan` (it refuses), so renewal does not re-check it. → Covered by the refusal rule at request time.

## Migration Plan

No data migration. `pendingPlanId` is optional, so stored subscriptions without it behave as before.
