# Feature Specification: Mid-Period Plan Change

**Feature Branch**: `001-change-plan`

**Created**: 2026-12-24

**Status**: Draft

**Input**: User description:

> # BILL-214: Let customers change their plan in the middle of a billing period
> 
> Customers keep asking support to move them to another plan without waiting for the renewal date.
> Add this to the subscription module.
> 
> ## What to build
> 
> Add `changePlan` to `src/subscriptions.ts`:
> 
> ```ts
> export type ChangeResult =
>     | { ok: true; subscription: Subscription; chargeCents: number; effective: 'now' | 'renewal' }
>     | { ok: false; reason: 'unknown_plan' | 'not_allowed' | 'same_plan' | 'too_many_seats' };
> 
> export function changePlan(sub: Subscription, newPlanId: string, today: string, plans: Plan[]): ChangeResult;
> ```
> 
> `today` is an ISO date in UTC (for example `"2026-03-16"`) inside the current billing period.
> The function returns a new subscription object and must not modify the one it was given.
> 
> `Subscription` gets one new optional field, `pendingPlanId?: string`, for a change that waits for the renewal.
> 
> ## Rules from product
> 
> **Upgrades.** A move to a plan with a higher price per seat on the same billing interval applies immediately.
> We charge the price difference for the rest of the period: (new price − old price) × seats × unused days ÷ days
> in the period, rounded to the nearest cent, half up. Unused days include today, so a change on the first day of
> the period costs the full difference. The period dates stay as they are.
> 
> **Downgrades.** A move to a plan with a lower or equal price per seat on the same interval is never refunded.
> It is scheduled: the subscription stays on the current plan, `pendingPlanId` is set, the charge is 0 and
> `effective` is `'renewal'`.
> 
> **Monthly and annual.** A switch between monthly and annual billing is always scheduled for the renewal,
> even when the new price is higher.
> 
> **Pending changes.** There is at most one pending change. A new scheduled change replaces the old one.
> An immediate upgrade removes a pending change. Asking for the plan that is already pending is `same_plan`.
> 
> **Same plan.** Asking for the plan the customer is already on is `same_plan`. One exception: if a change is
> pending, asking for the current plan cancels the pending change. That call succeeds with charge 0 and
> `effective: 'now'`, and the returned subscription has no `pendingPlanId`.
> 
> **Status.** Cancelled and past-due subscriptions cannot change plan: `not_allowed`.
> 
> **Trials.** While a subscription is trialing, every change applies immediately and costs nothing, whatever the
> direction and whatever the interval. The trial end and the period dates do not move. A trial never has a
> pending change.
> 
> **Seats.** If the subscription has more seats than the new plan allows, the change is refused with
> `too_many_seats`. This holds for immediate changes, scheduled changes and trials.
> 
> **Order of checks.** When several refusals apply, report the first of: `unknown_plan`, `not_allowed`,
> `same_plan`, `too_many_seats`.
> 
> **Renewal.** `renew` must apply a pending change: the new period runs on the pending plan, its length follows
> the pending plan's interval, the charge is the pending plan's price × seats, and the renewed subscription has
> no `pendingPlanId`.
> 
> ## Done when
> 
> The new behaviour is covered by tests in `tests/`, and `npm test` and `npm run typecheck` pass.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Upgrade immediately (Priority: P1)

A paying customer moves to a more expensive plan on the same billing interval and gets it at
once, paying only the price difference for the unused part of the period.

**Why this priority**: it is the main support request with direct revenue effect.

**Independent Test**: upgrade an active subscription on a chosen date and check the plan, the
charge and the unchanged period dates.

**Acceptance Scenarios**:

1. **Given** an active monthly Team subscription with 4 seats for 2026-03-01 to 2026-04-01,
   **When** it moves to monthly Business on 2026-03-16, **Then** the plan is Business at once and
   the charge is 5161 cents (2500 x 4 x 16 / 31).
2. **Given** the same subscription, **When** it upgrades on 2026-03-01, **Then** the charge is the
   full difference of 10000 cents.
3. **Given** a pending change, **When** the customer upgrades, **Then** the pending change is removed.

---

### User Story 2 - Schedule a downgrade or interval switch (Priority: P2)

A customer moves to a cheaper or equal plan, or between monthly and annual billing, and the change
takes effect at renewal with nothing charged or refunded today.

**Why this priority**: it covers the other half of plan moves and the renewal behaviour.

**Independent Test**: schedule a change, check the subscription is otherwise unchanged, renew it
and check the new plan, period length and charge.

**Acceptance Scenarios**:

1. **Given** an active Business subscription, **When** it moves to Team monthly, **Then** the plan
   stays, Team is pending, the charge is 0 and the change takes effect at renewal.
2. **Given** an active monthly subscription, **When** it moves to an annual plan, **Then** the
   change is scheduled even if the price is higher; the same applies from annual to monthly.
3. **Given** a pending change, **When** another scheduled change is requested, **Then** it replaces
   the old one.
4. **Given** a pending annual plan, **When** the subscription renews, **Then** the new period lasts
   one year on that plan, the charge is its price x seats and nothing is pending any more.

---

### User Story 3 - Cancel a pending change (Priority: P3)

A customer who scheduled a change asks for the current plan and the pending change is dropped.

**Why this priority**: it lets customers undo a scheduled change without support.

**Independent Test**: request the current plan on a subscription with a pending change.

**Acceptance Scenarios**:

1. **Given** a pending change, **When** the current plan is requested, **Then** the call succeeds
   with charge 0, effective now, and nothing pending.
2. **Given** no pending change, **When** the current plan is requested, **Then** it is refused as
   same plan.
3. **Given** a pending change, **When** the pending plan is requested again, **Then** it is refused
   as same plan.

---

### User Story 4 - Change freely during a trial (Priority: P4)

A trialing customer can try any plan; each change applies at once and costs nothing.

**Why this priority**: affects only trial customers and has no charge.

**Independent Test**: change a trialing subscription up, down and across intervals.

**Acceptance Scenarios**:

1. **Given** a trialing subscription, **When** it moves to any other plan that fits its seats,
   **Then** the plan changes now, the charge is 0 and trial end and period dates do not move.

### Edge Cases

- A new plan that does not exist is refused as unknown plan, even if the subscription is cancelled.
- Cancelled and past-due subscriptions are refused as not allowed, even when asking for their own plan.
- Same plan is reported before too many seats.
- Seats exactly equal to the new plan's limit are accepted; one more is refused, for immediate
  changes, scheduled changes and trials.
- A charge that lands exactly on half a cent is rounded up.
- On the last day of the period one day is still unused.
- A move to a different plan with an equal price on the same interval is a downgrade (scheduled).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST let a subscription change plan given the new plan, today's date and
  the plan catalogue, and answer with either the new subscription, the charge and when it takes
  effect (now or renewal), or a refusal reason.
- **FR-002**: A change MUST NOT alter the subscription that was passed in.
- **FR-003**: A higher price per seat on the same interval MUST apply immediately, with a charge of
  (new price - old price) x seats x unused days / days in period, rounded to the nearest cent, half
  up. Unused days include today. Period dates stay.
- **FR-004**: A lower or equal price per seat on the same interval MUST be scheduled with charge 0
  and no refund.
- **FR-005**: A switch between monthly and annual MUST be scheduled with charge 0, whatever the price.
- **FR-006**: There MUST be at most one pending change; a new scheduled change replaces it and an
  immediate upgrade removes it.
- **FR-007**: Asking for the current plan with no pending change, or for the pending plan, MUST be
  refused as same plan.
- **FR-008**: Asking for the current plan while a change is pending MUST cancel it, with charge 0,
  effective now.
- **FR-009**: Cancelled and past-due subscriptions MUST be refused as not allowed.
- **FR-010**: While trialing, every change MUST apply immediately with charge 0, keeping trial end
  and period dates, and leaving nothing pending.
- **FR-011**: A subscription with more seats than the new plan allows MUST be refused as too many
  seats, for every kind of change.
- **FR-012**: Refusals MUST be reported in this order: unknown plan, not allowed, same plan, too
  many seats.
- **FR-013**: Renewal MUST apply a pending change: period on the pending plan with its interval,
  charge of its price x seats, and nothing pending afterwards.

### Key Entities

- **Plan**: identifier, price per seat per period, billing interval, maximum seats.
- **Subscription**: current plan, status, seats, current period, trial end, and now an optional
  pending plan.
- **Change result**: success with new subscription, charge and effective time, or a refusal reason.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Customers can move to any allowed plan without waiting for support or the renewal date
  to make the request.
- **SC-002**: 100% of charges match the pro-rating rule to the cent, including half-cent cases.
- **SC-003**: 100% of the product rules in the ticket are confirmed by an automated check.
- **SC-004**: No customer is refunded or charged for a scheduled change before renewal.

## Assumptions

- Today's date lies inside the current billing period, as the request states; it is not re-validated.
- A current or pending plan that is missing from the catalogue is broken data and is reported as an
  error, as renewal already does, not as a refusal.
- The seat limit also applies to cancelling a pending change, since the rule covers immediate changes.
- A success that removes a pending change leaves no pending value at all, not an empty one.
- Collecting the charge, changing seat counts and user interfaces are out of scope.
- Existing date arithmetic for period ends is reused unchanged.
