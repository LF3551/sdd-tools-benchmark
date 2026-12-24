# Contract: changePlan

Module: `src/subscriptions.ts` (exported)

```ts
export type ChangeRefusal = 'unknown_plan' | 'not_allowed' | 'same_plan' | 'too_many_seats';
export type ChangeResult =
    | { ok: true; subscription: Subscription; chargeCents: number; effective: 'now' | 'renewal' }
    | { ok: false; reason: ChangeRefusal };

export function changePlan(sub: Subscription, newPlanId: string, today: string, plans: Plan[]): ChangeResult;
```

Preconditions: `today` is an ISO UTC date `YYYY-MM-DD` inside the current billing period.
Postconditions: the input `sub` is not modified; on success the returned subscription is a new object.
Refusal precedence: `unknown_plan`, `not_allowed`, `same_plan`, `too_many_seats`.

## renew (changed behaviour only)

`renew(sub, plans)` applies `sub.pendingPlanId` when present: the renewed plan is the pending plan,
`periodEnd` uses the pending plan's interval, the charge is the pending plan's `priceCents` times seats,
and the result has no `pendingPlanId`. Without a pending change the behaviour is unchanged.
