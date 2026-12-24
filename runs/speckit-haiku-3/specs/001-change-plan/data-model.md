# Data Model: Mid-Period Plan Change (BILL-214)

## Subscription (existing, one field added)

| Field | Type | Notes |
|-------|------|-------|
| id, customerId, planId, status, seats, periodStart, periodEnd, trialEnd | unchanged | |
| pendingPlanId | `string` (optional) | plan id that takes effect at renewal; absent when nothing is pending |

Invariants:
- `pendingPlanId`, when present, is a plan id from the plan list and differs from `planId`.
- A subscription with `status === 'trialing'` never has `pendingPlanId`.
- At most one pending change exists (the field is a single value).

## ChangeRefusal

`'unknown_plan' | 'not_allowed' | 'same_plan' | 'too_many_seats'`

## ChangeResult

- Success: `{ ok: true; subscription: Subscription; chargeCents: number; effective: 'now' | 'renewal' }`
- Refusal: `{ ok: false; reason: ChangeRefusal }`

## State transitions

| From | Request | To | Charge | effective |
|------|---------|----|--------|-----------|
| active, plan A, no pending | upgrade to B (same interval, higher price) | plan B, no pending | prorated | now |
| active, plan A, no pending | downgrade / equal price / interval switch to B | plan A, pending B | 0 | renewal |
| active, plan A, pending X | schedule B (not current, not X) | plan A, pending B | 0 | renewal |
| active, plan A, pending X | upgrade to B | plan B, no pending | prorated | now |
| active, plan A, pending X | request A | plan A, no pending | 0 | now |
| trialing, plan A | any allowed plan | plan B, no pending | 0 | now |
| active, plan A, pending B | renew | plan B, period from old periodEnd, no pending | pending plan price x seats | n/a |
