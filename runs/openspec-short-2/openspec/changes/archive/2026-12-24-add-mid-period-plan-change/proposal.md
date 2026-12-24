# Proposal

## Why

Customers ask support to move them to another plan before the renewal date (BILL-214). The subscription module has no way to do that.

## What Changes

- New `changePlan(sub, newPlanId, today, plans)` in `src/subscriptions.ts`, returning the subscription and the amount to charge.
- Upgrades apply immediately and charge the prorated difference for the rest of the period.
- Downgrades are stored as a pending change and take effect at renewal; nothing is refunded.
- `renew` applies a pending change.
- `Subscription` gains an optional `pendingPlanId`.

## Capabilities

### New Capabilities
- `subscription-plan-changes`: changing the plan of a subscription during a billing period, and applying waiting changes at renewal.

### Modified Capabilities

## Impact

`src/subscriptions.ts`, `tests/subscriptions.test.ts`. No new dependencies. Existing calls to `renew` behave as before when no change is waiting.
