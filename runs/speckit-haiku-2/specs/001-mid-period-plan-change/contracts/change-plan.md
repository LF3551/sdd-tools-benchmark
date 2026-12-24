# Contract: changePlan

```ts
export type ChangeResult =
    | { ok: true; subscription: Subscription; chargeCents: number; effective: 'now' | 'renewal' }
    | { ok: false; reason: 'unknown_plan' | 'not_allowed' | 'same_plan' | 'too_many_seats' };

export function changePlan(sub: Subscription, newPlanId: string, today: string, plans: Plan[]): ChangeResult;
```

- `Subscription` gains `pendingPlanId?: string`.
- `renew` keeps its signature and applies a pending change when present.
- Inputs are never mutated.
- Refusal priority: `unknown_plan`, `not_allowed`, `same_plan`, `too_many_seats`.
