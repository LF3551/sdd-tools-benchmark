# Contract: subscription module public API

```ts
export type ChangeResult =
    | { ok: true; subscription: Subscription; chargeCents: number; effective: 'now' | 'renewal' }
    | { ok: false; reason: 'unknown_plan' | 'not_allowed' | 'same_plan' | 'too_many_seats' };

export function changePlan(sub: Subscription, newPlanId: string, today: string, plans: Plan[]): ChangeResult;
```

- `today` is an ISO UTC date inside the current period.
- `sub` and `plans` are not modified; a success returns a new subscription object.
- Refusals are returned. An `Error` is thrown only if the subscription's current plan is missing
  from `plans`.

`renew(sub, plans): RenewalResult` keeps its signature. If `sub.pendingPlanId` is set, the returned
subscription is on that plan, its period follows that plan's interval, `chargeCents` is that plan's
price x seats, and it has no `pendingPlanId`. It throws if the pending plan is missing from `plans`.
