# Contract: `src/subscriptions.ts`

```ts
export type ChangeResult =
    | { ok: true; subscription: Subscription; chargeCents: number; effective: 'now' | 'renewal' }
    | { ok: false; reason: 'unknown_plan' | 'not_allowed' | 'same_plan' | 'too_many_seats' };

export function changePlan(sub: Subscription, newPlanId: string, today: string, plans: Plan[]): ChangeResult;
```

- **Preconditions**: `today` is a UTC ISO date with `periodStart <= today < periodEnd`.
- **Postconditions**: `sub` and `plans` are unmodified; on success `subscription` is a new object.
- **Throws**: `Unknown plan: <id>` only if `sub.planId` is missing from `plans` and the request
  passes checks 1 to 4.
- **Behaviour**: see the decision order in [data-model.md](../data-model.md).

`renew(sub, plans): RenewalResult` keeps its signature. With `pendingPlanId` set, the result has
`planId` equal to it, the period length of its interval, `chargeCents` = its price x seats and no
`pendingPlanId`. It still throws for cancelled subscriptions and unknown plans.
