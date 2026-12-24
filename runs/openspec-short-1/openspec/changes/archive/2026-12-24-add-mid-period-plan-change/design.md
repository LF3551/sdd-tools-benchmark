# Design

## Context

`renew` returns `{ subscription, chargeCents }`; functions are pure, money is integer cents, dates are ISO UTC strings.

## Goals / Non-Goals

**Goals:** one pure function for plan changes, consistent with `renew`.

**Non-Goals:** refunds or credits, seat changes, taking payment, changing how period dates are computed.

## Decisions

- `changePlan` returns the same `{ subscription, chargeCents }` shape as `renew`; the input is not mutated.
- The waiting change is an optional `pendingPlanId` on `Subscription`. A separate store would be more to keep in step.
- Upgrade means same interval and higher seat price. Comparing annualised prices across intervals was rejected: prorating a monthly period against an annual price is not defined by the ticket, and waiting never moves money.
- Proration: `round((new - old) * seats * daysLeft / periodDays)`, rounded once at the end.
- In a trial nothing has been paid, so an upgrade charges 0. Downgrades in a trial still wait, as the ticket says.

## Risks / Trade-offs

- A monthly-to-annual move to a bigger tier waits for the renewal -> the customer can first upgrade within monthly.
