# BILL-214: Let customers change their plan in the middle of a billing period

Customers keep asking support to move them to another plan without waiting for the renewal date.
Add this to the subscription module.

## What to build

Add `changePlan` to `src/subscriptions.ts`:

```ts
export type ChangeResult =
    | { ok: true; subscription: Subscription; chargeCents: number; effective: 'now' | 'renewal' }
    | { ok: false; reason: 'unknown_plan' | 'not_allowed' | 'same_plan' | 'too_many_seats' };

export function changePlan(sub: Subscription, newPlanId: string, today: string, plans: Plan[]): ChangeResult;
```

`today` is an ISO date in UTC (for example `"2026-03-16"`) inside the current billing period.
The function returns a new subscription object and must not modify the one it was given.

`Subscription` gets one new optional field, `pendingPlanId?: string`, for a change that waits for the renewal.

## Rules from product

**Upgrades.** A move to a plan with a higher price per seat on the same billing interval applies immediately.
We charge the price difference for the rest of the period: (new price − old price) × seats × unused days ÷ days
in the period, rounded to the nearest cent, half up. Unused days include today, so a change on the first day of
the period costs the full difference. The period dates stay as they are.

**Downgrades.** A move to a plan with a lower or equal price per seat on the same interval is never refunded.
It is scheduled: the subscription stays on the current plan, `pendingPlanId` is set, the charge is 0 and
`effective` is `'renewal'`.

**Monthly and annual.** A switch between monthly and annual billing is always scheduled for the renewal,
even when the new price is higher.

**Pending changes.** There is at most one pending change. A new scheduled change replaces the old one.
An immediate upgrade removes a pending change. Asking for the plan that is already pending is `same_plan`.

**Same plan.** Asking for the plan the customer is already on is `same_plan`. One exception: if a change is
pending, asking for the current plan cancels the pending change. That call succeeds with charge 0 and
`effective: 'now'`, and the returned subscription has no `pendingPlanId`.

**Status.** Cancelled and past-due subscriptions cannot change plan: `not_allowed`.

**Trials.** While a subscription is trialing, every change applies immediately and costs nothing, whatever the
direction and whatever the interval. The trial end and the period dates do not move. A trial never has a
pending change.

**Seats.** If the subscription has more seats than the new plan allows, the change is refused with
`too_many_seats`. This holds for immediate changes, scheduled changes and trials.

**Order of checks.** When several refusals apply, report the first of: `unknown_plan`, `not_allowed`,
`same_plan`, `too_many_seats`.

**Renewal.** `renew` must apply a pending change: the new period runs on the pending plan, its length follows
the pending plan's interval, the charge is the pending plan's price × seats, and the renewed subscription has
no `pendingPlanId`.

## Done when

The new behaviour is covered by tests in `tests/`, and `npm test` and `npm run typecheck` pass.
