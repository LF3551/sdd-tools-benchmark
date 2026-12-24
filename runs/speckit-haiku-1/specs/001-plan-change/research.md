# Research: Mid-Period Plan Change

## Proration formula

- **Decision**: charge = (new price − old price) × seats × unusedDays ÷ periodDays, with
  `unusedDays = daysBetween(today, periodEnd)` and `periodDays = daysBetween(periodStart, periodEnd)`.
- **Rationale**: The ticket says unused days include today, so a change on the first day costs the full
  difference (`daysBetween(periodStart, periodEnd)` equals `periodDays`). `daysBetween` already exists and
  counts whole UTC days.
- **Alternatives considered**: Counting from tomorrow (rejected: contradicts the ticket); floating-point
  division then `Math.round` (rejected: floating-point money is forbidden by the constitution and can round
  a half-cent the wrong way).

## Rounding to the nearest cent, halves up

- **Decision**: For non-negative integers `n` (numerator) and `d` (positive denominator):
  `Math.floor((2n + d) / (2d))`. Numerator is `diff * seats * unusedDays`, denominator is `periodDays`.
- **Rationale**: Exact integer arithmetic. `floor(x + 1/2)` for x = n/d equals `floor((2n + d) / (2d))`.
  Example: Starter to Team, 3 seats, 16 of 31 days: n = 1500 × 3 × 16 = 72000, d = 31,
  result = floor((144000 + 31) / 62) = 2323 cents.
- **Alternatives considered**: `Math.round(n / d)` (rejected: it rounds half toward +infinity for positive
  values, which matches only by accident, and it uses floating point).

## Upgrade vs scheduled decision

- **Decision**: Immediate upgrade only when interval is equal and the new price per seat is strictly higher.
  Equal or lower price on the same interval, or any interval switch, is scheduled.
- **Rationale**: Matches the ticket rules for upgrades, downgrades and interval switches exactly.
- **Alternatives considered**: Comparing monthly-equivalent prices across intervals (rejected: the ticket
  forces interval switches to be scheduled regardless of price).

## Check order

- **Decision**: unknown plan → not allowed (cancelled or past due) → same plan (with the cancel-pending
  exception) → already-pending plan is same plan → too many seats → trial immediate free change →
  upgrade or scheduled.
- **Rationale**: The ticket orders refusals as unknown plan, not allowed, same plan, too many seats. The
  pending-plan repeat check is placed with same plan because the ticket classes it as `same_plan`.
  The cancel-pending success path is checked before seats because it stays on the current plan.
- **Alternatives considered**: Checking seats before same plan (rejected: contradicts the stated order).

## Unknown current plan

- **Decision**: If the subscription's current `planId` is not in the catalogue, throw `Error`, matching
  `periodCharge` and `renew`.
- **Rationale**: The ticket defines refusals only for the requested plan; a broken subscription is a
  programming or data error, not a customer refusal.
- **Alternatives considered**: Returning `unknown_plan` (rejected: it would blame the customer's request).

## Clearing `pendingPlanId`

- **Decision**: Remove the key (`delete`) on the copied object instead of setting it to `undefined`.
- **Rationale**: The ticket says "has no `pendingPlanId`"; a deleted key satisfies `toBeUndefined` and
  `'pendingPlanId' in sub === false`, which the tests assert.
