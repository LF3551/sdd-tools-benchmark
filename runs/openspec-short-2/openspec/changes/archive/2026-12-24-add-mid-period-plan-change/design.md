# Design

## Context

One pure module; `renew` returns `{ subscription, chargeCents }`. Plans may be monthly or yearly.

## Goals / Non-Goals

**Goals:** pure functions with integer cents, same result shape as `renew`.

**Non-Goals:** refunds or credits, seat changes, taking the payment, fixing month-end rollover in `nextPeriodStart`.

## Decisions

- Upgrade is decided by yearly price per seat, so monthly and yearly plans are comparable. Raw `priceCents` would call any monthly-to-yearly move an upgrade.
- An upgrade keeps the current period and charges the yearly-rate difference for the remaining share. Alternative: start a new period today and credit unused time; rejected because the credit of a yearly plan can exceed the new price and would need a refund.
- The waiting change is an optional `pendingPlanId` on `Subscription`.
- `changePlan` returns `RenewalResult`-shaped `{ subscription, chargeCents }`.
- Seats are checked when the change is requested; the module has no way to change seats afterwards.

## Risks / Trade-offs

- [A monthly-to-yearly upgrade bills the stub at the yearly rate] → the yearly price starts at renewal; documented in the spec.
- [Callers must persist `pendingPlanId`] → the field is optional, so old records stay valid.
