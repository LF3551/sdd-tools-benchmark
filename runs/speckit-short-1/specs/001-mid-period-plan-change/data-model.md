# Data Model

## Subscription (extended)

| Field | Type | Rule |
|-------|------|------|
| `pendingPlanId` | optional string | Plan that takes over at the next renewal |

All other fields are unchanged. `Plan` is unchanged.

## ChangeResult

Same shape as `RenewalResult`: `subscription` and `chargeCents` (0 or more).

## Validation

Reject: invalid date; cancelled; past_due; unknown current or new plan; same plan with nothing
waiting; seats above the new plan's `maxSeats`; date outside the period (not for trials).

## State transitions

| From | Request | Result | Charge |
|------|---------|--------|--------|
| any | upgrade | `planId` = new, pending cleared | prorated |
| any | downgrade | pending = new | 0 |
| pending set | current plan | pending cleared | 0 |
| trialing | any other plan | `planId` = new, pending cleared | 0 |
| pending set | renew | `planId` = pending, pending cleared | new plan's full period |
