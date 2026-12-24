# Contract: Subscriptions module (public API for this feature)

The module is consumed in-process by other billing-service modules. There is no network contract.

## changePlan

```ts
export function changePlan(sub: Subscription, newPlanId: string, today: string, plans: Plan[]): ChangeResult;
```

- `sub`: not modified.
- `newPlanId`: a plan id; checked against `plans`.
- `today`: ISO `YYYY-MM-DD` in UTC, inside the current billing period. Not read from the clock.
- `plans`: plan catalogue (use `PLANS` in production).
- Returns `ChangeResult` (see data-model.md). Refusals are returned as values, not thrown.
- Throws `Error` only if the subscription's current `planId` is not in `plans`.

## renew (extended behaviour)

```ts
export function renew(sub: Subscription, plans: Plan[]): RenewalResult;
```

- Existing behaviour is unchanged, except that a `pendingPlanId` is applied as described in data-model.md.
- Still throws `Error('Cannot renew a cancelled subscription')` for cancelled subscriptions.
- Throws `Error` if `pendingPlanId` is not in `plans`.

## Types

```ts
export interface Subscription { /* existing fields */ pendingPlanId?: string; }
export type ChangeResult =
    | { ok: true; subscription: Subscription; chargeCents: number; effective: 'now' | 'renewal' }
    | { ok: false; reason: 'unknown_plan' | 'not_allowed' | 'same_plan' | 'too_many_seats' };
```
