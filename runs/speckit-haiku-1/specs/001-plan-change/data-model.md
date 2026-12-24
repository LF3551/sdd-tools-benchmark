# Data Model: Mid-Period Plan Change

## Subscription (extended)

| Field | Type | Notes |
|-------|------|-------|
| `pendingPlanId` | `string` (optional) | NEW. Present only while a scheduled change waits for renewal. At most one. Never set while `status` is `trialing`. Removed by an immediate upgrade, by a cancel-pending call, and by renewal. |

All existing fields are unchanged.

## ChangeResult

```text
ChangeResult =
  | { ok: true,  subscription: Subscription, chargeCents: number, effective: 'now' | 'renewal' }
  | { ok: false, reason: 'unknown_plan' | 'not_allowed' | 'same_plan' | 'too_many_seats' }
```

- `chargeCents` is a non-negative integer. It is 0 for every scheduled, trial and cancel-pending result.
- `effective` is `'renewal'` only for scheduled changes.

## State transitions for `changePlan`

| Current state | Request | Result |
|---------------|---------|--------|
| any, plan unknown | any | refused `unknown_plan` |
| cancelled or past_due | any known plan | refused `not_allowed` |
| active or trialing | current plan, pending set | pending removed, charge 0, `now` |
| active or trialing | current plan, nothing pending | refused `same_plan` |
| any | plan equal to pending plan | refused `same_plan` |
| any | plan with more seats than `maxSeats` | refused `too_many_seats` |
| trialing | any other plan | planId changed, charge 0, `now`, no pending |
| active | same interval, higher price per seat | planId changed, pending removed, prorated charge, `now` |
| active | same interval, equal or lower price per seat | pending set, charge 0, `renewal` |
| active | other interval | pending set, charge 0, `renewal` |

## Renewal (extended)

For a subscription with `pendingPlanId`:
- `planId` becomes the pending plan, `pendingPlanId` is removed.
- `periodStart` = previous `periodEnd`; `periodEnd` = `nextPeriodStart(previous periodEnd, pending plan interval)`.
- `chargeCents` = pending plan `priceCents` × seats.
- `status`: trialing becomes active (as today; a trial never has a pending change, so this only affects the
  existing rule).

Without `pendingPlanId`, renewal is unchanged.
