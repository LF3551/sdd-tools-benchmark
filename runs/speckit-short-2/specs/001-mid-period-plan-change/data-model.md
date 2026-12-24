# Data Model: Mid-Period Plan Change

## Plan (unchanged)

`id`, `name`, `priceCents` (per seat per period, integer), `interval` (`month` | `year`),
`maxSeats`.

## Subscription (one field added)

| Field | Type | Rules |
|-------|------|-------|
| `pendingPlanId` | `string`, optional | Plan that takes effect at renewal. Absent when nothing waits; never equal to `planId`. |

Validation on change:

- `Subscription.status`: `cancelled` rejects; `past_due` rejects immediate upgrades.
- `Subscription.seats`: must not exceed the target `Plan.maxSeats`, at request and at renewal.
- `Subscription.periodStart` / `periodEnd`: `periodStart <= today < periodEnd`.

## PlanChangeResult

`{ subscription: Subscription; chargeCents: number }`, `chargeCents` a non-negative integer.

## State transitions of `pendingPlanId`

| From | Event | To |
|------|-------|----|
| absent or X | deferred change to Y | Y |
| X | current plan requested | absent |
| absent or X | immediate upgrade | absent |
| X | renewal | absent (`planId` = X) |
