# Proposal

## Why

Customers ask support to move them to another plan in the middle of a billing period. Today the subscription module
has no way to change a plan, so every change waits for support or the renewal date. The change adds the plan change
rules to the subscription module so the rules are defined once and tested.

## What Changes

- Add `changePlan(sub, newPlanId, today, plans)` to `src/subscriptions.ts`. It returns a `ChangeResult` and never
  mutates the subscription it receives.
- Upgrades (higher price per seat, same interval) apply immediately and charge the prorated difference for the rest
  of the period, rounded half up to the cent.
- Downgrades (lower or equal price per seat, same interval) are never refunded. They are scheduled for the renewal
  through the new optional `Subscription.pendingPlanId` field.
- Monthly/annual switches are always scheduled for the renewal.
- At most one pending change exists. Asking for the current plan while a change is pending cancels that change.
- Trialing subscriptions change plan immediately at no cost, in any direction and interval.
- Cancelled and past-due subscriptions are refused with `not_allowed`.
- Seat count above the new plan's `maxSeats` is refused with `too_many_seats`.
- `renew` applies a pending change: the new period runs on the pending plan, its length follows the pending plan's
  interval, the charge is the pending plan's price times seats, and the renewed subscription has no `pendingPlanId`.

## Capabilities

### New Capabilities

- `subscription-plan-change`: how a customer moves an existing subscription to another plan within a billing period
  (immediate upgrades with proration, scheduled downgrades and interval switches, pending-change handling, trials,
  refusals) and how renewal applies a pending change.

### Modified Capabilities

None. There is no existing spec under `openspec/specs/`, so the behaviour of `renew` for a pending change is part of
the new capability.

## Impact

- `src/subscriptions.ts`: new `changePlan` function, `ChangeResult` type, `pendingPlanId` field on `Subscription`,
  and `renew` extended to apply a pending plan.
- `tests/subscriptions.test.ts`: new test cases for the plan change rules and the renewal of a pending change.
- No API, database, or dependency changes. Callers that do not set `pendingPlanId` keep their current behaviour.
