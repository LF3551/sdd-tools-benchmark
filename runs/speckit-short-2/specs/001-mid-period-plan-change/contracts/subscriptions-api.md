# Contract: `src/subscriptions.ts`

## `changePlan(sub, newPlanId, today, plans): PlanChangeResult`

Pure; `sub` is not modified.

| Case | `planId` | period | `pendingPlanId` | `chargeCents` |
|------|----------|--------|-----------------|---------------|
| trial, higher monthly price | new | same | removed | 0 |
| upgrade, same interval | new | same | removed | round((new - old) × seats × remaining / total) |
| upgrade, month to year | new | `today` to `today` + 1 year | removed | round(new × seats - old × seats × remaining / total) |
| other different plan | same | same | new | 0 |
| current plan, change waiting | same | same | removed | 0 |

`remaining` = days from `today` to `periodEnd`; `total` = days in the period.

Errors (`Error`, in this order):

1. `Cannot change the plan of a cancelled subscription`
2. `Invalid date: <today>`
3. `Date <today> is outside the current period`
4. `Unknown plan: <id>` (current or new)
5. `Already on plan: <id>` (current plan, nothing waiting)
6. `Plan <id> allows at most <n> seats`
7. `Cannot upgrade a past due subscription`

## `renew(sub, plans): RenewalResult`

Unchanged when nothing waits. With `pendingPlanId`: use that plan for `planId`, period length and
charge, remove `pendingPlanId`; throws `Unknown plan` or the seat limit error.
