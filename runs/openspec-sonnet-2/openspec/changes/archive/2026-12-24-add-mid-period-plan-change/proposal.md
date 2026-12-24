# Proposal

## Why

Customers ask support to move them to another plan before the renewal date, and the subscription module has no way to do it (BILL-214).

## What Changes

- Add `changePlan(sub, newPlanId, today, plans)` to `src/subscriptions.ts`, returning a `ChangeResult` and never modifying its input.
- Upgrades on the same billing interval apply immediately with a prorated charge; downgrades and interval switches are scheduled for the renewal; trials change immediately for free.
- Refusals: `unknown_plan`, `not_allowed`, `same_plan`, `too_many_seats`, reported in that order.
- Add the optional field `Subscription.pendingPlanId`.
- `renew` applies a pending change.

## Capabilities

### New Capabilities
- `subscription-plan-changes`: changing a subscription's plan mid-period, including proration, scheduled changes, refusals and applying a scheduled change at renewal.

### Modified Capabilities

None. There are no specs under `openspec/specs/` yet.

## Impact

`src/subscriptions.ts` (new function and type, new optional field, `renew` behaviour) and `tests/`. No new dependencies. Subscriptions without `pendingPlanId` renew as before.
