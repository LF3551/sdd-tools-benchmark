# Data Model: Mid-Period Plan Change

## Subscription (extended)

| Field | Type | Rules |
|---|---|---|
| `planId` | string | Current plan; changes on immediate changes and at renewal |
| `status` | `'trialing' \| 'active' \| 'past_due' \| 'cancelled'` | `cancelled`, `past_due` cannot change plan |
| `seats` | number | Must be <= requested plan's `maxSeats`; equal is allowed |
| `periodStart`, `periodEnd` | ISO date | Never modified by a plan change; `periodEnd` exclusive |
| `trialEnd` | ISO date, optional | Never modified by a plan change |
| `pendingPlanId` | string, optional (**new**) | Absent (not `undefined`-valued) when nothing is pending; never equals `planId`; never set while trialing |

## Plan (unchanged)

`id`, `priceCents` (per seat per period), `interval` (`month` or `year`), `maxSeats`.

## ChangeResult (new)

- Success: `ok: true`, `subscription`, `chargeCents` (integer >= 0), `effective` (`now` or `renewal`).
- Refusal: `ok: false`, `reason` (`unknown_plan`, `not_allowed`, `same_plan`, `too_many_seats`).

## Decision order

1. Requested plan unknown -> `unknown_plan`
2. Status `cancelled` or `past_due` -> `not_allowed`
3. Requested = pending, or requested = current with nothing pending -> `same_plan`
4. Seats > requested `maxSeats` -> `too_many_seats`
5. Requested = current (pending exists) -> remove pending; 0; now
6. Trialing -> switch; 0; now; no pending
7. Same interval and higher price -> switch; prorated; now; remove pending
8. Otherwise -> set pending; 0; renewal

## State transitions of the pending change

| From | Event | To |
|---|---|---|
| none | scheduled change | pending X |
| pending X | scheduled change Y | pending Y |
| pending X | request current plan | none |
| pending X | immediate upgrade | none |
| pending X | renewal | none (X becomes current) |
| pending X | refused request | pending X |
