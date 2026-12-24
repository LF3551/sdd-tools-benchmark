# Feature Specification: Mid-Period Plan Change

**Feature Branch**: `001-mid-period-plan-change` (no branch created; workspace is not a git-branch flow)

**Created**: 2026-12-24

**Status**: Draft

**Input**: User description: "BILL-214: Let customers change their plan in the middle of a billing period" (full text in `TICKET.md`)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Upgrade immediately with a prorated charge (Priority: P1)

A customer on a lower-priced plan wants a higher-priced plan now instead of at renewal. The subscription moves to the new plan at once, and the customer is charged only for the unused part of the current period at the price difference.

**Why this priority**: Upgrades are the main reason support receives requests today; they carry the most revenue impact.

**Independent Test**: Create an active subscription on a cheaper plan, request a higher-priced plan mid-period, and verify the new plan is active, the period dates are unchanged, and the prorated charge equals the rounded formula result.

**Acceptance Scenarios**:

1. **Given** an active monthly subscription with 4 seats on a lower-priced plan, **When** the customer switches to a higher price per seat on the same interval on day 16 of a 31-day period, **Then** the change applies now, the charge is (new price − old price) × 4 × 16 ÷ 31 rounded half up to the cent, and the period dates stay the same.
2. **Given** the same subscription on the first day of the period, **When** the customer upgrades, **Then** the charge is the full (new price − old price) × seats.
3. **Given** a pending downgrade exists, **When** the customer upgrades immediately, **Then** the pending change is removed from the result.

---

### User Story 2 - Downgrade at renewal without refund (Priority: P1)

A customer wants a cheaper plan. Nothing changes until the next renewal; the customer keeps the current plan and nothing is refunded or charged now.

**Why this priority**: Downgrades must never create refunds, so they are the second risk-critical path.

**Independent Test**: Request a lower-priced plan mid-period and verify the subscription keeps its plan, carries the pending plan, charges 0, and reports `effective: 'renewal'`.

**Acceptance Scenarios**:

1. **Given** an active subscription, **When** the customer requests a plan with a lower or equal price per seat on the same interval, **Then** the plan is unchanged, the pending plan is set to the requested plan, the charge is 0, and `effective` is `'renewal'`.
2. **Given** a pending change exists, **When** the customer requests another scheduled change, **Then** the new one replaces the old one.
3. **Given** a pending change exists, **When** the customer asks for the plan that is already pending, **Then** the request is refused with `same_plan`.

---

### User Story 3 - Switch billing interval and cancel a pending change (Priority: P2)

A customer moves between monthly and annual billing, which always takes effect at renewal. A customer who changed their mind can ask for their current plan again to cancel a pending change.

**Why this priority**: Important for correctness, but lower volume than upgrades and downgrades.

**Independent Test**: Request a monthly-to-annual switch and verify it is scheduled; then request the current plan while a change is pending and verify the pending change is removed.

**Acceptance Scenarios**:

1. **Given** an active monthly subscription, **When** the customer switches to an annual plan, **Then** the change is scheduled for renewal even if the annual price per seat is higher, and the charge is 0.
2. **Given** a pending change exists, **When** the customer requests the current plan, **Then** the request succeeds with charge 0, `effective: 'now'`, and the returned subscription has no pending plan.
3. **Given** no pending change exists, **When** the customer requests the current plan, **Then** the request is refused with `same_plan`.

---

### User Story 4 - Free changes during a trial and renewal applies the pending plan (Priority: P2)

While a subscription is trialing, any plan change applies immediately at no cost. When the period renews, a pending change becomes the plan of the new period.

**Why this priority**: Trials and renewals are the remaining lifecycle paths that must stay consistent with the rules above.

**Independent Test**: Change plans on a trialing subscription and verify immediate application at zero charge with trial dates unchanged; renew a subscription with a pending change and verify the new plan, interval-based period length, charge, and cleared pending plan.

**Acceptance Scenarios**:

1. **Given** a trialing subscription, **When** the customer changes to any plan in any direction or interval, **Then** the change applies now, costs 0, and the trial end and period dates do not move.
2. **Given** a subscription with a pending change to an annual plan, **When** it renews, **Then** the new period runs on the pending plan, its length follows the pending plan's interval, the charge is the pending plan's price × seats, and the renewed subscription has no pending plan.

---

### Edge Cases

- A cancelled or past-due subscription asks for a change: refused with `not_allowed`.
- The requested plan id does not exist: refused with `unknown_plan`, which takes priority over every other refusal.
- The subscription has more seats than the requested plan allows: refused with `too_many_seats`, for immediate changes, scheduled changes, and trials alike.
- Several refusals apply at once: the first in the order `unknown_plan`, `not_allowed`, `same_plan`, `too_many_seats` is reported.
- A change must never modify the subscription object it was given.
- A trial never has a pending change.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST provide a plan change operation that takes the current subscription, the requested plan id, today's date (UTC ISO date inside the current period), and the plan catalogue, and returns either success with the new subscription, the charge in cents, and the effective timing (`'now'` or `'renewal'`), or a refusal with one reason.
- **FR-002**: The operation MUST NOT modify the subscription it is given; it returns a new subscription object.
- **FR-003**: The subscription MUST carry one optional pending plan id, set only while a change waits for renewal.
- **FR-004**: An upgrade (higher price per seat on the same interval) MUST apply immediately and charge (new price − old price) × seats × unused days ÷ days in period, rounded to the nearest cent with halves rounded up. Unused days MUST include today. The period dates MUST NOT change.
- **FR-005**: A move to a plan with a lower or equal price per seat on the same interval MUST be scheduled: the plan stays, the pending plan id is set, the charge is 0, and effective is `'renewal'`. It MUST NOT produce a refund.
- **FR-006**: A switch between monthly and annual intervals MUST always be scheduled for renewal, regardless of price.
- **FR-007**: At most one pending change MUST exist; a new scheduled change replaces the existing one; an immediate upgrade removes it.
- **FR-008**: Requesting the plan that is already pending MUST be refused with `same_plan`.
- **FR-009**: Requesting the current plan MUST be refused with `same_plan`, except when a change is pending: then it MUST cancel the pending change, succeed with charge 0 and effective `'now'`, and return a subscription without a pending plan id.
- **FR-010**: Cancelled and past-due subscriptions MUST be refused with `not_allowed`.
- **FR-011**: While a subscription is trialing, every change MUST apply immediately at zero charge regardless of direction or interval, MUST NOT move the trial end or period dates, and MUST NOT leave a pending change.
- **FR-012**: If the subscription's seats exceed the requested plan's maximum, the change MUST be refused with `too_many_seats` for immediate, scheduled, and trial changes alike.
- **FR-013**: When several refusals apply, the reported reason MUST be the first of `unknown_plan`, `not_allowed`, `same_plan`, `too_many_seats`.
- **FR-014**: Renewal MUST apply a pending change: the new period runs on the pending plan, its length follows that plan's interval, the charge is the pending plan's price × seats, and the renewed subscription has no pending plan id.
- **FR-015**: The new behaviour MUST be covered by automated tests in the existing test suite, and the test and type-check commands MUST pass.

### Key Entities

- **Subscription**: Existing entity; gains one optional pending plan reference.
- **Plan**: Existing catalogue entry with price per seat, billing interval, and maximum seats.
- **Change result**: Either a success (new subscription, charge in cents, effective timing) or a refusal (one reason).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Every upgrade, downgrade, interval switch, trial change, cancellation of a pending change, and renewal-with-pending-change scenario in this specification has at least one automated test that passes.
- **SC-002**: Prorated charges match the stated formula to the cent in all tested cases, including the first day and the last day of a period.
- **SC-003**: No change operation alters its input subscription, verified by test.
- **SC-004**: The full test suite and type check pass with no failures.

## Assumptions

- The ticket's rules are the complete product definition; no additional plan types, currencies, or tax handling are in scope.
- "Unused days" counts from today inclusive to the period end exclusive, which equals the difference in whole days between today and the period end.
- The plan catalogue passed in contains every plan a subscription can reference; an unknown id is reported as `unknown_plan`.
- Persistence, payment capture, and customer notifications are out of scope; the operation only computes the new state and the charge.
- Dates are ISO `YYYY-MM-DD` strings in UTC, as in the existing module.
