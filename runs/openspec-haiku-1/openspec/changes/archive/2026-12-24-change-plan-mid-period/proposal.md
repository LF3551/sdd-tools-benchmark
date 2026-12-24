# Proposal

## Why

Customers keep asking support to move them to another plan without waiting for the renewal date. Each request is a manual billing adjustment. The subscription module has no way to represent a plan change inside a billing period, so the rules (prorated upgrades, deferred downgrades, trial handling) live nowhere in code.

## What Changes

- Add `changePlan(sub, newPlanId, today, plans)` to `src/subscriptions.ts`. It returns a `ChangeResult` and never mutates the subscription it receives.
- Add optional `pendingPlanId` to `Subscription` for a change that waits for the renewal.
- Upgrades (higher price per seat, same billing interval) apply immediately and charge the prorated difference.
- Downgrades (lower or equal price per seat, same interval) and monthly/annual switches are scheduled for the renewal and cost nothing now.
- Changes during a trial apply immediately at no charge.
- `renew` applies a pending change: the new period runs on the pending plan.

## Capabilities

### New Capabilities
- `subscription-plan-change`: how a customer moves an existing subscription to another plan, immediately or at the next renewal, including prorated charges, pending changes, refusals and the renewal that applies a pending change.

### Modified Capabilities
<!-- None. There are no existing specs in openspec/specs/. -->

## Impact

- `src/subscriptions.ts`: new `changePlan`, new `ChangeResult` type, new `Subscription.pendingPlanId` field, `renew` extended to apply a pending plan.
- `tests/`: new test file covering the change rules and the renewal change.
- No API, storage or dependency changes. Callers of `renew` see the same result shape; a subscription with a pending change renews onto the pending plan.
