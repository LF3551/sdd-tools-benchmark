# Proposal

## Why

Customers ask support to move them to another plan without waiting for the renewal date (BILL-214). The subscription module has no way to do it.

## What Changes

- New `changePlan(sub, newPlanId, today, plans)` in `src/subscriptions.ts`.
- Upgrades apply at once and charge the prorated difference.
- Other changes wait for the renewal; nothing is refunded.
- `renew` applies a waiting change. `Subscription` gains an optional waiting plan id.

## Capabilities

### New Capabilities
- `subscription-plan-changes`: moving a subscription to another plan, mid-period or at renewal.

### Modified Capabilities

None.

## Impact

`src/subscriptions.ts` and its tests. No new dependencies. Callers that persist subscriptions must also store the new optional field.
