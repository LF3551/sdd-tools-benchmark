# Proposal

## Why

Customers ask support to move them to another plan in the middle of a billing period. Today this needs a manual
change and waiting for the renewal date. The subscription module has no way to represent or price a plan change.

## What Changes

- Add `changePlan` to `src/subscriptions.ts`. It returns a new subscription and never mutates its input.
- Upgrades (higher price per seat, same billing interval) apply immediately and charge the prorated price difference.
- Downgrades (lower or equal price per seat, same billing interval) and switches between monthly and annual billing
  are scheduled for the renewal. No refund is given. The subscription keeps its current plan until then.
- Add an optional `pendingPlanId` field to `Subscription` for a change waiting for the renewal. At most one pending
  change exists at a time.
- Trialing subscriptions change plan immediately and free of charge, in any direction and for any interval.
- `renew` applies a pending change: the new period runs on the pending plan and is charged at its price.
- Refusals are reported with a reason: `unknown_plan`, `not_allowed`, `same_plan`, `too_many_seats`.

## Capabilities

### New Capabilities

- `subscription-plan-change`: Mid-period plan changes for a seat-based subscription, including prorated upgrade
  charges, scheduled downgrades and interval switches, pending changes, trial changes, and how renewal applies a
  pending change.

### Modified Capabilities

None. The repository has no existing capability specs under `openspec/specs/`.

## Impact

- `src/subscriptions.ts`: new `changePlan` function, new `ChangeResult` type, new optional `pendingPlanId` field,
  and `renew` extended to apply a pending change.
- `tests/`: new tests for the plan change rules and for renewal with a pending change.
- No API, storage or dependency changes. The module is pure and has no callers in this repository.
