# Proposal

## Why

Customers keep asking support to move them to another plan without waiting for the renewal date (BILL-214). The subscription module has no way to change a plan.

## What Changes

- Add `changePlan(sub, newPlanId, today, plans)` and the `ChangeResult` type to `src/subscriptions.ts`: immediate prorated upgrades, downgrades and interval switches scheduled for renewal, free immediate changes during a trial, and ordered refusals.
- Add the optional field `Subscription.pendingPlanId`.
- `renew` applies a pending change: pending plan, its interval and price, and no `pendingPlanId` afterwards.

## Capabilities

### New Capabilities
- `subscription-plan-changes`: changing a subscription's plan mid-period, including proration, pending changes, refusals and how renewal applies a pending change.

### Modified Capabilities

None. The project has no specs yet.

## Impact

- `src/subscriptions.ts` (new function and type, new optional field, changed `renew`).
- `tests/` (new tests).
- No new dependencies. Existing behaviour of subscriptions without a pending change is unchanged.
