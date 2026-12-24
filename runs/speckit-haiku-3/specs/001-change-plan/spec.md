# Feature Specification: Mid-Period Plan Change (BILL-214)

**Feature Branch**: `main` (no branch created; working tree only)

**Created**: 2026-12-24

**Status**: Draft

**Input**: User description: "BILL-214: Let customers change their plan in the middle of a billing period. Customers keep asking support to move them to another plan without waiting for the renewal date. Add this to the subscription module. Add `changePlan` to `src/subscriptions.ts` returning a `ChangeResult` (ok with subscription, chargeCents, effective 'now' | 'renewal'; or refusal with reason 'unknown_plan' | 'not_allowed' | 'same_plan' | 'too_many_seats'). `today` is an ISO UTC date inside the current billing period. Returns a new subscription and must not modify the input. `Subscription` gets an optional `pendingPlanId`. Upgrades apply immediately with a prorated charge. Downgrades are scheduled, never refunded. Monthly/annual switches are always scheduled. One pending change at most. Same plan cancels a pending change. Cancelled and past-due cannot change. Trials change for free and immediately. Seat limits apply to every change. Refusal order: unknown_plan, not_allowed, same_plan, too_many_seats. Renewal applies a pending change."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Upgrade mid-period with a prorated charge (Priority: P1)

A customer on an active plan asks to move to a plan with a higher price per seat on the same billing interval. The change takes effect immediately. The customer pays only for the part of the current period that is left, and the billing period dates do not change.

**Why this priority**: This is the main reason support receives these requests. Without it the feature does not exist.

**Independent Test**: Call the change with a monthly Starter subscription (4 seats) moving to monthly Team on a date in the middle of the period and check the returned plan, charge, and period dates.

**Acceptance Scenarios**:

1. **Given** an active monthly Starter subscription with 3 seats in the period 2026-03-01 to 2026-04-01, **When** the customer changes to monthly Team on 2026-03-16, **Then** the result is ok, `effective` is `'now'`, the subscription plan is Team, and the charge is the price difference times seats times unused days divided by days in period, rounded to the nearest cent, half up (unused days include today).
2. **Given** the same subscription, **When** the change happens on the first day of the period (2026-03-01), **Then** the charge equals the full price difference times seats.
3. **Given** an upgrade is applied, **When** the result is read, **Then** `periodStart` and `periodEnd` are unchanged.
4. **Given** a pending downgrade exists, **When** the customer upgrades immediately, **Then** the pending change is removed from the returned subscription.

---

### User Story 2 - Downgrade or interval switch is scheduled for renewal (Priority: P1)

A customer asks for a plan with a lower or equal price per seat on the same interval, or asks to switch between monthly and annual billing. Nothing is refunded and nothing is charged now. The customer keeps the current plan until renewal and the requested plan is recorded as pending.

**Why this priority**: Equally central to the rules; prevents refunds and makes renewal behaviour predictable.

**Independent Test**: Call the change from monthly Team to monthly Starter and check that the plan is unchanged, `pendingPlanId` is set, the charge is 0, and `effective` is `'renewal'`.

**Acceptance Scenarios**:

1. **Given** an active monthly Team subscription, **When** the customer asks for monthly Starter, **Then** the result is ok, charge 0, `effective` `'renewal'`, the plan stays Team, and `pendingPlanId` is `'starter-month'`.
2. **Given** an active monthly Team subscription, **When** the customer asks for annual Team (higher total but a switch of interval), **Then** the change is scheduled, charge 0, `effective` `'renewal'`.
3. **Given** a plan with the same price per seat on the same interval, **When** the customer asks for it, **Then** the change is scheduled, not applied immediately.

---

### User Story 3 - Pending change lifecycle and renewal (Priority: P2)

A customer may have at most one pending change. A new scheduled change replaces the old one. Asking again for the plan that is already pending is refused. Asking for the current plan while a change is pending cancels the pending change. At renewal, the pending plan becomes the plan for the new period.

**Why this priority**: Needed for correctness of scheduled changes, but depends on story 2.

**Independent Test**: Schedule a downgrade, replace it with another scheduled change, cancel it by requesting the current plan, and separately renew a subscription with a pending plan.

**Acceptance Scenarios**:

1. **Given** an active annual Team subscription with a pending change to `starter-month`, **When** the customer schedules monthly Team (an interval switch), **Then** the result is ok, charge 0, `effective` `'renewal'`, and only the latest scheduled change (`team-month`) is pending.
2. **Given** a pending change to `starter-month`, **When** the customer asks for `starter-month` again, **Then** the result is refused with `same_plan`.
3. **Given** a pending change, **When** the customer asks for the current plan, **Then** the result is ok with charge 0, `effective` `'now'`, and no `pendingPlanId`.
4. **Given** a subscription with pending plan `starter-month`, **When** it is renewed, **Then** the new period runs on Starter with a length from Starter's interval, the charge is Starter's price times seats, and `pendingPlanId` is removed.

---

### User Story 4 - Trials, refusals, and seat limits (Priority: P2)

Trialing subscriptions can change plan freely and immediately. Cancelled and past-due subscriptions cannot change plan. Any change that would leave more seats than the new plan allows is refused.

**Why this priority**: Protects revenue and data correctness at the boundaries.

**Independent Test**: Run a trialing subscription through an upgrade and a downgrade across intervals (expect charge 0 and immediate effect), then run a cancelled subscription (expect `not_allowed`), then request a plan with fewer seats than the subscription has (expect `too_many_seats`).

**Acceptance Scenarios**:

1. **Given** a trialing subscription, **When** the customer changes to any other plan in any direction or interval, **Then** the change applies immediately, the charge is 0, `effective` is `'now'`, and the trial end and period dates are unchanged.
2. **Given** a cancelled or past-due subscription, **When** the customer asks for any plan, **Then** the result is `not_allowed`.
3. **Given** a subscription with 30 seats, **When** the customer asks for Starter (maximum 3 seats), **Then** the result is `too_many_seats`, for immediate and scheduled changes and for trials.
4. **Given** a request for a plan id not in the plan list, **When** the change is made, **Then** the result is `unknown_plan`.
5. **Given** several refusals apply, **When** the change is made, **Then** the first in the order `unknown_plan`, `not_allowed`, `same_plan`, `too_many_seats` is reported.

---

### Edge Cases

- A change requested on the last day of the period (today equals the day before period end) is charged for one unused day.
- A rounding case where the exact result is halfway between two cents rounds up (for example 0.5 cent becomes 1 cent).
- Requesting the current plan while a pending change exists and the subscription is trialing: trials never hold a pending change, so this is a plain `same_plan`.
- Requesting the current plan with no pending change is `same_plan`.
- The input subscription object must not be modified by any call, including refusals.
- A cancelled subscription asking for an unknown plan returns `unknown_plan` (order of checks).
- Monthly to annual with a higher total price is still scheduled, not charged.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST provide a function `changePlan(sub, newPlanId, today, plans)` in `src/subscriptions.ts` that returns a `ChangeResult`.
- **FR-002**: `ChangeResult` MUST be either `{ ok: true, subscription, chargeCents, effective }` with `effective` of `'now'` or `'renewal'`, or `{ ok: false, reason }` with `reason` of `'unknown_plan' | 'not_allowed' | 'same_plan' | 'too_many_seats'`.
- **FR-003**: The function MUST NOT modify the subscription it receives; it MUST return a new subscription object for success results.
- **FR-004**: `Subscription` MUST gain an optional field `pendingPlanId?: string`.
- **FR-005**: An upgrade (higher price per seat, same billing interval) MUST apply immediately, set `effective` to `'now'`, and charge `round_half_up((newPrice - oldPrice) * seats * unusedDays / daysInPeriod)` in cents, where `unusedDays` includes `today` and `daysInPeriod` is the number of days from period start to period end.
- **FR-006**: An upgrade MUST keep `periodStart` and `periodEnd` unchanged and MUST remove any `pendingPlanId`.
- **FR-007**: A move to a plan with a lower or equal price per seat on the same interval (downgrade or same price) MUST be scheduled: the plan stays, `pendingPlanId` is set to the requested plan, `chargeCents` is 0, and `effective` is `'renewal'`. It MUST NOT be refunded.
- **FR-008**: A switch between monthly and annual billing MUST always be scheduled, regardless of price.
- **FR-009**: At most one pending change MUST exist; a new scheduled change MUST replace the existing one.
- **FR-010**: Requesting the plan that is already pending MUST be refused with `same_plan`.
- **FR-011**: Requesting the current plan with a pending change MUST succeed with charge 0, `effective` `'now'`, and no `pendingPlanId` in the result.
- **FR-012**: Requesting the current plan with no pending change MUST be refused with `same_plan`.
- **FR-013**: Subscriptions with status `cancelled` or `past_due` MUST be refused with `not_allowed` for every request.
- **FR-014**: While a subscription is `trialing`, every change MUST apply immediately (`effective` `'now'`), cost 0, leave the trial end and period dates unchanged, and never create a pending change.
- **FR-015**: If the subscription's seat count exceeds the new plan's `maxSeats`, the request MUST be refused with `too_many_seats`, for immediate, scheduled, and trial changes alike.
- **FR-016**: When several refusals apply, the first in the order `unknown_plan`, `not_allowed`, `same_plan`, `too_many_seats` MUST be reported.
- **FR-017**: `renew` MUST apply a pending change: the new period runs on the pending plan, its length follows the pending plan's interval, the charge is the pending plan's price times seats, and the renewed subscription has no `pendingPlanId`.
- **FR-018**: Existing behaviour of `renew`, `periodCharge`, and the other exported functions MUST remain unchanged when no pending change exists.
- **FR-019**: The behaviour above MUST be covered by automated tests in `tests/`, and `npm test` and `npm run typecheck` MUST pass.

### Key Entities

- **Subscription**: Existing entity; gains optional `pendingPlanId` referencing a plan in the plan list.
- **Plan**: Existing entity (id, price per seat in cents, interval, maximum seats); read only by this feature.
- **ChangeResult**: Outcome of a change request: either success (new subscription, charge in cents, when it takes effect) or refusal with a reason.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Every rule in the ticket (upgrade, downgrade, interval switch, pending handling, trial, status, seats, check order, renewal) has at least one automated test that passes.
- **SC-002**: Charges match the stated proration formula to the cent in every tested case, including the half-cent rounding case and the first-day and last-day cases.
- **SC-003**: No test call changes the input subscription object.
- **SC-004**: The full test suite and the type check pass with zero failures.

## Assumptions

- "Price per seat" comparisons use `priceCents` from the plan list; price comparison is done only between plans with the same interval, and an interval switch is always scheduled.
- `today` is supplied by the caller and is inside the current billing period; the function does not read the system clock and does not validate that `today` falls inside the period.
- The current plan of a subscription is always present in the plan list; if it is missing, the existing error behaviour of `periodCharge` applies.
- Seat limits are checked only against the new plan's `maxSeats`; the change does not alter seat count.
- Prorated charges use integer cents and integer arithmetic for the rounding rule, so no floating-point error affects the result.
- Refund handling, payment capture, and invoicing are outside this feature; the function only returns the amount to charge.
- The spec is written for the TypeScript module described in the ticket; the public signature is part of the requirement, not an implementation choice.
