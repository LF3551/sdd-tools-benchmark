# Contract: `src/subscriptions.ts`

```ts
export type ChangeResult =
    | { ok: true; subscription: Subscription; chargeCents: number; effective: 'now' | 'renewal' }
    | { ok: false; reason: 'unknown_plan' | 'not_allowed' | 'same_plan' | 'too_many_seats' };

export function changePlan(sub: Subscription, newPlanId: string, today: string, plans: Plan[]): ChangeResult;
```

- Precondition: `periodStart <= today < periodEnd`.
- Never modifies `sub`; a successful result holds a new object.
- Throws `Unknown plan: <id>` only if the subscription's current plan is missing from `plans`
  and it is needed to price or classify the change.

`renew(sub, plans)` keeps its signature. With `pendingPlanId` set it renews on that plan and
returns a subscription without the field.
