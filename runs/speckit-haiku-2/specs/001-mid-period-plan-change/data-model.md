# Data Model: Mid-Period Plan Change

## Subscription (extended)

| Field | Type | Notes |
|-------|------|-------|
| existing fields | — | unchanged |
| `pendingPlanId` | `string?` | Only for a scheduled change; absent on trials and after renewal |

Invariants: at most one pending change; `pendingPlanId` is never set while `status === 'trialing'`;
a pending change never equals `planId` (pending same-as-current is cancelled, not stored).

## ChangeResult

Discriminated union on `ok`: success carries `subscription`, `chargeCents`, `effective`; refusal carries `reason`.

## State transitions

- active/past-due: upgrade → new `planId`, `pendingPlanId` cleared, charge prorated, `effective: 'now'`.
- active: downgrade or interval switch → `pendingPlanId` set, charge 0, `effective: 'renewal'`.
- active with pending: same-as-current request → `pendingPlanId` cleared, charge 0, `effective: 'now'`.
- trialing: any valid change → `planId` set, no pending, charge 0, `effective: 'now'`.
- renew: pending applied → `planId = pendingPlanId`, `pendingPlanId` removed, period from pending plan interval.
