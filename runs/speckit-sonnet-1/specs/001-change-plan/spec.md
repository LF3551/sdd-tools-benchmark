# Feature Specification: Mid-Period Plan Change

**Feature Branch**: `001-change-plan`

**Created**: 2026-12-24

**Status**: Draft

**Input**: User description: "BILL-214: Let customers change their plan in the middle of a billing period" (full text in `TICKET.md`)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Upgrade immediately and pay the difference (Priority: P1)

A customer on a paid, active subscription moves to a more expensive plan with the same billing
interval and gets it at once. They pay only the price difference for the unused part of the period.

**Why this priority**: It is the most frequent support request with revenue attached, and on its
own already removes the need to wait for renewal in order to upgrade.

**Independent Test**: Take an active monthly subscription, request a dearer monthly plan on a known
day, and check the new plan, the charge and that the period dates are unchanged.

**Acceptance Scenarios**:

1. **Given** an active subscription with 4 seats on Team (monthly, 24.00 per seat), period 1 March
   to 1 April, **When** the customer moves to Business (monthly, 49.00) on 16 March, **Then** the
   plan changes now, the charge is 51.61 (25.00 x 4 x 16 / 31) and the period dates are unchanged.
2. **Given** the same subscription, **When** the change is made on 1 March, **Then** the charge is
   the full difference, 100.00.
3. **Given** the same subscription, **When** the change is made on 31 March, **Then** one day is
   charged: 3.23.
4. **Given** a calculation that ends on exactly half a cent, **When** the charge is computed,
   **Then** it is rounded up.
5. **Given** a subscription with a pending change, **When** an immediate upgrade happens, **Then**
   the pending change is removed.

---

### User Story 2 - Schedule a downgrade or interval switch for renewal (Priority: P2)

A customer moves to a cheaper or equally priced plan, or switches between monthly and annual. They
keep what they paid for until the period ends, pay nothing now, and are moved at renewal.

**Why this priority**: Completes the set of changes a paying customer can ask for; without the
renewal step a scheduled change would never take effect.

**Independent Test**: Schedule a change, confirm the current plan stays and nothing is charged, then
renew and check the plan, period length and charge.

**Acceptance Scenarios**:

1. **Given** an active Business (monthly) subscription, **When** the customer asks for Team
   (monthly), **Then** the plan stays, Team is pending, the charge is 0 and it takes effect at
   renewal.
2. **Given** an active monthly subscription, **When** the customer asks for an annual plan with a
   higher price, **Then** the change is scheduled, not applied.
3. **Given** an active annual subscription, **When** the customer asks for a monthly plan, **Then**
   the change is scheduled.
4. **Given** a plan of equal price on the same interval, **When** requested, **Then** the change is
   scheduled.
5. **Given** a subscription with a pending annual change, **When** it renews, **Then** the new
   period is one year long on the pending plan, the charge is that plan's price x seats and nothing
   is pending.

---

### User Story 3 - Replace or cancel a pending change (Priority: P3)

A customer who scheduled a change can choose a different one or keep the current plan after all.

**Why this priority**: Corrects mistakes without contacting support; only relevant once scheduling
exists.

**Independent Test**: With a pending change, request another scheduled plan, the pending plan and
the current plan, and check each outcome.

**Acceptance Scenarios**:

1. **Given** a pending change, **When** another scheduled change is requested, **Then** it replaces
   the old one.
2. **Given** a pending change, **When** the pending plan is requested again, **Then** the request is
   refused as "same plan".
3. **Given** a pending change, **When** the current plan is requested, **Then** the pending change
   is cancelled, the charge is 0 and the outcome is effective now.
4. **Given** no pending change, **When** the current plan is requested, **Then** the request is
   refused as "same plan".

---

### User Story 4 - Change freely during a trial (Priority: P4)

A trialing customer can try any plan. Every change applies at once and is free.

**Why this priority**: Affects only customers who have not paid yet.

**Independent Test**: On a trialing subscription, request a dearer, a cheaper and an annual plan
and check each applies at once with no charge and no date change.

**Acceptance Scenarios**:

1. **Given** a trialing subscription, **When** any other plan is requested (dearer, cheaper or with
   another interval), **Then** it applies now with charge 0, trial end and period dates unchanged,
   and nothing pending.

---

### User Story 5 - Refuse changes that are not permitted (Priority: P1)

A request that cannot be honoured is refused with one clear reason and nothing changes.

**Why this priority**: A wrong acceptance would bill a customer incorrectly or exceed plan limits.

**Independent Test**: Trigger each refusal alone and in combination and check the reported reason.

**Acceptance Scenarios**:

1. **Given** any subscription, **When** a plan that does not exist is requested, **Then** the reason
   is "unknown plan".
2. **Given** a cancelled or past-due subscription, **When** any existing plan is requested,
   **Then** the reason is "not allowed".
3. **Given** more seats than the requested plan allows, **When** the change would be immediate,
   scheduled or during a trial, **Then** the reason is "too many seats".
4. **Given** several refusals apply, **When** the request is made, **Then** the first of unknown
   plan, not allowed, same plan, too many seats is reported.

---

### Edge Cases

- Seats exactly equal to the new plan's maximum are accepted.
- Change on the first day of the period (full difference) and on the last day (one day).
- Exact half cent rounds up.
- Equal price per seat on the same interval is treated as a downgrade.
- A dearer plan on another interval is still scheduled.
- A scheduled change that replaces a pending one is subject to the same seat limit; if refused, the
  earlier pending change stays.
- Cancelling a pending change is subject to the seat limit of the current plan.
- A refused request leaves the subscription exactly as it was.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Customers MUST be able to request a different plan on any day of the current billing
  period; the answer states either the updated subscription, the amount to charge and whether it
  takes effect now or at renewal, or one refusal reason.
- **FR-002**: The original subscription record MUST NOT be altered by a request; the result is a new
  record.
- **FR-003**: A higher price per seat on the same interval MUST apply immediately, charging
  (new price - old price) x seats x unused days / days in period, rounded to the nearest cent, half
  up. Unused days include today. Period dates do not change.
- **FR-004**: A lower or equal price per seat on the same interval MUST be scheduled for renewal
  with charge 0 and never refunded.
- **FR-005**: A switch between monthly and annual billing MUST be scheduled for renewal regardless of
  price.
- **FR-006**: There MUST be at most one pending change; a new scheduled change replaces it and an
  immediate upgrade removes it.
- **FR-007**: Requesting the pending plan MUST be refused as "same plan".
- **FR-008**: Requesting the current plan MUST be refused as "same plan" when nothing is pending, and
  MUST cancel the pending change (charge 0, effective now) when something is pending.
- **FR-009**: Cancelled and past-due subscriptions MUST be refused as "not allowed".
- **FR-010**: While trialing, every change MUST apply immediately at no cost, leaving trial end and
  period dates unchanged and nothing pending.
- **FR-011**: A request for a plan that allows fewer seats than the subscription has MUST be refused
  as "too many seats", for immediate changes, scheduled changes and trials.
- **FR-012**: A request for a plan that does not exist MUST be refused as "unknown plan".
- **FR-013**: When several refusals apply, the first of unknown plan, not allowed, same plan, too
  many seats MUST be reported.
- **FR-014**: Renewal MUST apply a pending change: the new period runs on the pending plan with that
  plan's interval, the charge is its price x seats, and nothing remains pending.

### Key Entities *(include if feature involves data)*

- **Plan**: an offer with a price per seat per period, a billing interval and a seat limit.
- **Subscription**: a customer's current plan, status, seat count, current period, optional trial end
  and, new with this feature, an optional pending plan.
- **Change outcome**: acceptance (updated subscription, charge, when effective) or refusal (reason).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Customers can change plan on 100% of days in a billing period without waiting for
  renewal to submit the request.
- **SC-002**: Every upgrade charge matches the product formula to the cent.
- **SC-003**: No downgrade or interval switch ever produces a refund or an immediate charge for a
  paying customer.
- **SC-004**: 100% of scheduled changes are in effect after the next renewal.
- **SC-005**: Every refused request reports exactly one reason and changes nothing.

## Assumptions

- The requested day lies inside the current billing period (first day included, end day excluded);
  the caller guarantees this.
- The subscription's current plan exists in the offered plans; if it does not, this is a data error
  rather than a refusal the customer can act on.
- The seat limit applies to every accepted request, including cancelling a pending change.
- A pending plan is still offered, and still fits the seat count, at renewal; changing seat counts is
  outside this feature.
- Collecting the money, persisting the result and notifying the customer are outside this feature.
- How period end dates are derived from start dates is existing behaviour and is not changed.
