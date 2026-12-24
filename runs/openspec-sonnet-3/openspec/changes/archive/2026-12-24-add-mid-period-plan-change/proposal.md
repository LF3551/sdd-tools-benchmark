# Proposal

## Why

Customers ask support to move them to another plan without waiting for the renewal date (BILL-214). The subscription module has no way to change a plan.

## What Changes

- Add `changePlan(sub, newPlanId, today, plans)` and the `ChangeResult` type to `src/subscriptions.ts`.
- Same-interval upgrades apply immediately with a prorated charge; downgrades and interval switches are scheduled for renewal; trials switch immediately for free.
- Add the optional `Subscription.pendingPlanId` field.
- `renew` applies a pending change.

## Capabilities

### New Capabilities
- `subscription-plan-changes`: changing a subscription's plan during a billing period, including pending changes and their application at renewal.

### Modified Capabilities

None. `openspec/specs/` holds no capabilities yet.

## Impact

- `src/subscriptions.ts`: new function and type, one new optional field, `renew` behaviour extended. Existing callers are unaffected when `pendingPlanId` is absent.
- `tests/`: new tests.
- No new dependencies.
