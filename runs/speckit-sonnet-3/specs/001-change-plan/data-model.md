# Data Model: Mid-Period Plan Change

## Plan (unchanged)

`id`, `name`, `priceCents` (per seat per period), `interval` (`month` | `year`), `maxSeats`.

## Subscription (one new field)

| Field | Type | Rule |
|-------|------|------|
| `pendingPlanId` | optional string | plan that takes over at renewal; at most one; never set on a trial |

All other fields are unchanged.

## ChangeResult

- success: `subscription`, `chargeCents` (integer >= 0), `effective` (`now` | `renewal`)
- refusal: `reason` (`unknown_plan` | `not_allowed` | `same_plan` | `too_many_seats`)

## Validation order

1. new plan exists, else `unknown_plan`
2. status is not `cancelled` or `past_due`, else `not_allowed`
3. requested plan is not the pending plan, and is not the current plan without a pending change,
   else `same_plan`
4. `seats <= newPlan.maxSeats`, else `too_many_seats`

## State transitions

| State | Request | Result | pending after | Charge | Effective |
|-------|---------|--------|---------------|--------|-----------|
| pending set | current plan | plan unchanged | removed | 0 | now |
| trialing | other plan | plan switched | none | 0 | now |
| active | higher price, same interval | plan switched | removed | pro-rated | now |
| active | lower or equal price, same interval | plan unchanged | new plan | 0 | renewal |
| active | other interval | plan unchanged | new plan | 0 | renewal |
| pending set | renewal | plan = pending, new period by its interval | removed | price x seats | - |
