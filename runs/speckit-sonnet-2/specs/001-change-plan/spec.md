# Feature Specification: Change Plan in the Middle of a Billing Period

**Feature Branch**: `001-change-plan`

**Created**: 2026-12-24

**Status**: Draft

**Input**: User description: "BILL-214: Let customers change their plan in the middle of a billing period" (full text in `TICKET.md`)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Upgrade immediately (Priority: P1)

A customer moves to a plan with a higher price per seat on the same billing interval and gets it
at once, paying only the price difference for the unused part of the period.

**Why this priority**: It is the most frequent support request and it involves a charge.

**Independent Test**: Request an upgrade on a known day of a period and compare the new plan and
the charge with the hand-computed values.

**Acceptance Scenarios**:

1. **Given** an active monthly Team subscription with 4 seats for 2026-03-01 to 2026-04-01,
   **When** the customer moves to Business on 2026-03-16, **Then** the plan changes now, the charge
   is (4900 - 2400) x 4 x 16 / 31 = 5161 cents, and the period dates are unchanged.
2. **Given** the same subscription, **When** the change is made on 2026-03-01, **Then** the charge
   is the full difference, 10000 cents.
3. **Given** an upgrade whose exact charge ends in half a cent, **When** it is applied, **Then**
   the charge is rounded up.
4. **Given** a pending change, **When** the customer upgrades immediately, **Then** the pending
   change is removed.

---

### User Story 2 - Schedule a change for the renewal (Priority: P1)

A downgrade, or any switch between monthly and annual billing, waits for the renewal date, and the
renewal then bills the new plan.

**Why this priority**: Without the renewal step a scheduled change would never take effect.

**Independent Test**: Request a downgrade, then renew, and check plan, period and charge.

**Acceptance Scenarios**:

1. **Given** an active Business subscription, **When** the customer moves to Team, **Then** the
   plan stays Business, Team is pending, the charge is 0 and the change takes effect at renewal.
2. **Given** a different plan with an equal price per seat on the same interval, **When** it is
   requested, **Then** it is scheduled.
3. **Given** a monthly subscription, **When** an annual plan is requested (even a higher-priced
   one), **Then** it is scheduled; the same holds from annual to monthly.
4. **Given** a pending change, **When** another scheduled change is requested, **Then** it
   replaces the pending one.
5. **Given** a pending annual plan, **When** the subscription renews, **Then** the plan switches,
   the new period lasts one year, the charge is that plan's price x seats and nothing is pending.

---

### User Story 3 - Cancel a pending change (Priority: P2)

A customer with a pending change asks for the current plan and the pending change is dropped.

**Why this priority**: It lets customers undo a mistake without support.

**Independent Test**: Schedule a downgrade, request the current plan, check nothing is pending.

**Acceptance Scenarios**:

1. **Given** a pending change, **When** the current plan is requested, **Then** the call succeeds,
   the charge is 0, it takes effect now and nothing is pending.

---

### User Story 4 - Change plan during a trial (Priority: P2)

A trialing customer switches to any plan immediately and free of charge.

**Why this priority**: Trial users explore plans before paying.

**Independent Test**: Change a trialing subscription up, down and across intervals.

**Acceptance Scenarios**:

1. **Given** a trialing subscription, **When** any other plan is requested, **Then** it applies
   now with charge 0, and trial end and period dates do not move.

---

### User Story 5 - Refuse changes that are not possible (Priority: P1)

A change that must not happen is refused with one reason.

**Why this priority**: A wrong change leads to wrong billing.

**Independent Test**: Trigger each refusal alone and in combination.

**Acceptance Scenarios**:

1. **Given** a plan that does not exist, **When** it is requested, **Then** `unknown_plan`.
2. **Given** a cancelled or past-due subscription, **When** a change is requested, **Then**
   `not_allowed`.
3. **Given** the current plan with nothing pending, or the plan already pending, **When**
   requested, **Then** `same_plan`.
4. **Given** more seats than the new plan allows, **When** the change is immediate, scheduled or
   during a trial, **Then** `too_many_seats`.
5. **Given** several refusals apply, **Then** the first of `unknown_plan`, `not_allowed`,
   `same_plan`, `too_many_seats` is reported.

### Edge Cases

- Seats exactly equal to the new plan's maximum are allowed.
- A change on the last day of a period charges one day of the difference.
- Cancelling a pending change while the seats exceed the current plan's maximum is refused with
  `too_many_seats`, because the seat rule covers every change.
- A refused or successful request leaves the original subscription untouched.
- Renewal of a trial that changed plan bills the new plan.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST offer a plan change for a subscription, a target plan, the current
  date and the plan list, returning either the new subscription with charge and effective time
  (`now` or `renewal`), or a refusal reason.
- **FR-002**: The given subscription MUST NOT be modified.
- **FR-003**: A higher price per seat on the same interval MUST apply immediately, keep the period
  dates and remove any pending change.
- **FR-004**: The upgrade charge MUST be (new price - old price) x seats x unused days / days in
  the period, rounded to the nearest cent, half up; unused days include today.
- **FR-005**: A lower or equal price per seat on the same interval MUST be scheduled for the
  renewal with charge 0 and no refund.
- **FR-006**: A change of interval MUST be scheduled for the renewal with charge 0.
- **FR-007**: At most one change may be pending; a new scheduled change replaces it.
- **FR-008**: Requesting the pending plan, or the current plan with nothing pending, MUST be
  refused as `same_plan`.
- **FR-009**: Requesting the current plan while a change is pending MUST cancel it, with charge 0
  and effective `now`.
- **FR-010**: Cancelled and past-due subscriptions MUST be refused as `not_allowed`.
- **FR-011**: During a trial every change MUST apply immediately with charge 0, without moving
  trial end or period dates, and MUST leave nothing pending.
- **FR-012**: A plan allowing fewer seats than the subscription has MUST be refused as
  `too_many_seats`.
- **FR-013**: Refusals MUST be reported in the order `unknown_plan`, `not_allowed`, `same_plan`,
  `too_many_seats`.
- **FR-014**: Renewal MUST apply a pending change: the new period runs on the pending plan with
  its interval, the charge is its price x seats, and nothing is pending afterwards.

### Key Entities

- **Plan**: identifier, price per seat per period, billing interval, maximum seats.
- **Subscription**: current plan, status, seats, current period, optional trial end, and a new
  optional pending plan.
- **Change result**: success (new subscription, charge, effective time) or refusal reason.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Customers can change plan on any day of a period without waiting for support.
- **SC-002**: 100% of upgrade charges equal the hand-computed pro-rata amount to the cent.
- **SC-003**: No downgrade or interval switch produces a charge or refund before renewal.
- **SC-004**: 100% of scheduled changes are billed on the new plan at the next renewal.
- **SC-005**: Every refused request names exactly one reason.

## Assumptions

- The given date lies inside the current billing period; the caller guarantees it.
- The subscription's current plan exists in the plan list; if not, this is a data error and not a
  refusal reason.
- A pending plan still exists in the plan list at renewal; if not, this is a data error.
- Seats do not change between scheduling and renewal (no seat-change operation exists), so the
  seat limit is not rechecked at renewal.
- Existing period arithmetic (including month-end overflow) is unchanged and out of scope.
- Persisting the subscription and collecting the charge are outside this module.
