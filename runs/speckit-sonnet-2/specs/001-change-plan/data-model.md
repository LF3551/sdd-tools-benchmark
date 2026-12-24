# Data Model: Change Plan

## Plan (unchanged)
`id`, `name`, `priceCents` (per seat per period), `interval` (`month` | `year`), `maxSeats`.

## Subscription
Existing fields unchanged, plus:

| Field | Type | Rules |
|-------|------|-------|
| `pendingPlanId` | optional string | At most one. Absent when nothing is pending (property removed, not set to undefined). Never equal to `planId`. Never present while trialing. |

`planId`: changes only on an immediate change or at renewal.
`seats`: must not exceed `maxSeats` of a requested plan, else `too_many_seats`.
`status`: `cancelled` and `past_due` refuse changes.

## ChangeResult
- Success: `ok: true`, `subscription`, `chargeCents` (integer >= 0), `effective` (`now` | `renewal`).
- Refusal: `ok: false`, `reason` (`unknown_plan` | `not_allowed` | `same_plan` | `too_many_seats`).

## State transitions of `pendingPlanId`

| From | Event | To |
|------|-------|----|
| none | scheduled change | pending B |
| pending B | scheduled change to C | pending C |
| pending B | immediate upgrade | none |
| pending B | request current plan | none |
| pending B | renewal | none, `planId` = B |
