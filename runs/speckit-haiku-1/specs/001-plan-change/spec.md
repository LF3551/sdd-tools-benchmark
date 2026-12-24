# Feature Specification: Mid-Period Plan Change

**Feature Branch**: `001-plan-change`

**Created**: 2026-12-24

**Status**: Draft

**Input**: User description: "BILL-214: Let customers change their plan in the middle of a billing period. Customers keep asking support to move them to another plan without waiting for the renewal date. Add this to the subscription module." (full ticket text is the source of the rules below)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Upgrade immediately with a prorated charge (Priority: P1)

A customer on a plan wants more capability now. They move to a plan with a higher price per seat on the same billing interval. The change takes effect at once, the customer is charged only for the rest of the current period, and the billing period dates stay as they are.

**Why this priority**: Upgrades are the main reason support receives these requests and they carry the revenue impact; without them the feature delivers no value.

**Independent Test**: Create an active monthly subscription on the Starter plan with 3 seats, request the Team monthly plan on day 16 of a 31-day period, and verify the plan changes at once, the charge equals the prorated difference, and the period dates are unchanged.

**Acceptance Scenarios**:

1. **Given** an active monthly subscription on Starter with 3 seats in a period from 2026-03-01 to 2026-04-01, **When** the customer requests Team (monthly) on 2026-03-16, **Then** the change is applied now, the charge is the price difference times seats times unused days divided by days in the period, rounded to the nearest cent with halves going up, and the period start and end are unchanged.
2. **Given** the same subscription, **When** the customer requests Team (monthly) on the first day of the period, **Then** the charge is the full price difference times seats.
3. **Given** a subscription that has a pending change, **When** the customer makes an immediate upgrade, **Then** the pending change is removed from the result.

---

### User Story 2 - Downgrade at the next renewal (Priority: P2)

A customer wants a cheaper or equal-priced plan. The move is never refunded. The subscription stays on its current plan until renewal, the requested plan is recorded as pending, and nothing is charged now.

**Why this priority**: Downgrades prevent refund disputes and make the scheduled-change model used by other flows necessary, but they are secondary to upgrades.

**Independent Test**: Create an active monthly subscription on Team with 4 seats, request Starter monthly, and verify the plan does not change yet, the pending plan is Starter, the charge is 0, and the effective date is renewal.

**Acceptance Scenarios**:

1. **Given** an active monthly Team subscription, **When** the customer requests Starter (monthly), **Then** the subscription keeps Team, records Starter as pending, the charge is 0 and the change takes effect at renewal.
2. **Given** a subscription with a pending change to Starter, **When** the customer requests Business (monthly) which is an upgrade, **Then** the upgrade applies immediately and the pending change is removed.
3. **Given** a subscription with a pending change to Starter, **When** the customer requests Team (monthly) which is a scheduled change, **Then** Team replaces Starter as the single pending change.
4. **Given** a subscription with a pending change to Starter, **When** the customer requests the pending plan again, **Then** the request is refused as the same plan.
5. **Given** a subscription with a pending change, **When** the customer requests their current plan, **Then** the pending change is cancelled, the call succeeds with charge 0 and effective now, and the returned subscription has no pending plan.

---

### User Story 3 - Switch between monthly and annual billing at renewal (Priority: P2)

A customer changes the billing interval. The switch is always scheduled for the renewal, even when the new price is higher, so no mid-period charge is made.

**Why this priority**: It is a common request, but it reuses the scheduled-change behaviour from User Story 2.

**Independent Test**: Create an active monthly Team subscription, request Team (annual), and verify the change is pending for renewal with charge 0 even though the annual price per seat is the same or higher.

**Acceptance Scenarios**:

1. **Given** an active monthly Team subscription, **When** the customer requests Team (annual), **Then** the change is scheduled for renewal, the charge is 0 and the current plan is unchanged.
2. **Given** an active annual Business subscription, **When** the customer requests Team (monthly), **Then** the change is scheduled for renewal and the charge is 0.

---

### User Story 4 - Free, immediate changes during a trial (Priority: P2)

A customer on a trial can try another plan without any charge. Every change applies immediately, whatever the direction and interval. The trial end date and the period dates do not move, and a trial never holds a pending change.

**Why this priority**: Trial users evaluate plans before buying; free immediate changes keep the trial simple.

**Independent Test**: Create a trialing monthly Starter subscription with a trial end date, request Business (annual), and verify the plan changes at once, the charge is 0, and the trial end and period dates are unchanged.

**Acceptance Scenarios**:

1. **Given** a trialing monthly Starter subscription, **When** the customer requests Business (annual), **Then** the change applies now, the charge is 0, the trial end date and period dates are unchanged, and no pending plan is set.
2. **Given** a trialing subscription, **When** the customer requests a cheaper plan, **Then** the change applies now at charge 0 and is not scheduled.

---

### User Story 5 - Renewal applies a pending change (Priority: P2)

When a billing period ends, a subscription with a pending change starts the new period on the pending plan. The new period length follows the pending plan's billing interval, the charge uses the pending plan's price, and the renewed subscription has no pending change.

**Why this priority**: Without it, scheduled downgrades and interval switches would never take effect.

**Independent Test**: Create an active monthly Team subscription with 4 seats and a pending change to Team (annual), renew it, and verify the new period is one year long, the charge is the annual Team price times 4 seats, and no pending plan remains.

**Acceptance Scenarios**:

1. **Given** an active monthly Team subscription with 4 seats and a pending change to Starter, **When** it renews, **Then** the new period runs one month on Starter, the charge is the Starter price times 4 seats, and no pending plan remains.
2. **Given** an active monthly Team subscription with a pending change to Team (annual), **When** it renews, **Then** the new period runs one year and the charge is the annual Team price times the seats.
3. **Given** a subscription without a pending change, **When** it renews, **Then** the behaviour is unchanged from today.

---

### Edge Cases

- A plan id that does not exist in the plan catalogue is refused as an unknown plan, and this check comes first.
- A cancelled or past-due subscription is refused as not allowed for every kind of change.
- A subscription with more seats than the target plan allows is refused as too many seats. This applies to immediate changes, scheduled changes and trial changes.
- When several refusals apply at once, only the first in this order is reported: unknown plan, not allowed, same plan, too many seats.
- Asking for the current plan when nothing is pending is refused as the same plan.
- A change on the last day of a period is charged for one unused day (the day itself counts as unused).
- The subscription passed to a change operation is never modified; a new subscription is returned.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST allow a customer to request a plan change for an existing subscription, given the subscription, the requested plan identifier, the current date (ISO date, UTC, inside the current billing period) and the plan catalogue.
- **FR-002**: The system MUST return either a success result containing the new subscription, the charge in cents and the effective timing (now or renewal), or a failure result containing exactly one reason from: unknown plan, not allowed, same plan, too many seats.
- **FR-003**: The system MUST NOT modify the subscription it receives; every change MUST produce a new subscription value.
- **FR-004**: An upgrade (higher price per seat on the same billing interval) MUST apply immediately and charge (new price − old price) × seats × unused days ÷ days in the period, rounded to the nearest cent with halves going up. Unused days MUST include the current day. The period dates MUST NOT change.
- **FR-005**: A move to a plan with a lower or equal price per seat on the same billing interval MUST NOT be refunded. It MUST be scheduled: the subscription keeps its current plan, the requested plan is recorded as pending, the charge is 0 and the effective timing is renewal.
- **FR-006**: A switch between monthly and annual billing MUST always be scheduled for renewal, with charge 0, even when the new price is higher.
- **FR-007**: A subscription MUST have at most one pending change. A new scheduled change MUST replace any existing pending change. An immediate upgrade MUST remove any pending change.
- **FR-008**: Requesting the plan that is already pending MUST be refused as same plan.
- **FR-009**: Requesting the current plan MUST be refused as same plan, except when a change is pending: then the pending change MUST be cancelled, the call MUST succeed with charge 0 and effective now, and the returned subscription MUST have no pending plan.
- **FR-010**: Cancelled and past-due subscriptions MUST NOT change plan; the request is refused as not allowed.
- **FR-011**: While a subscription is trialing, every plan change MUST apply immediately at charge 0, regardless of direction or interval. The trial end date and period dates MUST NOT change, and a trialing subscription MUST NOT hold a pending change.
- **FR-012**: If the subscription has more seats than the requested plan allows, the change MUST be refused as too many seats. This applies to immediate, scheduled and trial changes.
- **FR-013**: When several refusals apply, the reason reported MUST be the first that applies in this order: unknown plan, not allowed, same plan, too many seats.
- **FR-014**: Renewal MUST apply a pending change: the new period MUST run on the pending plan, its length MUST follow the pending plan's billing interval, the charge MUST be the pending plan's price times seats, and the renewed subscription MUST have no pending plan.
- **FR-015**: Renewal of a subscription without a pending change MUST behave as it does today.
- **FR-016**: Renewal of a cancelled subscription MUST remain refused.
- **FR-017**: The subscription record MUST carry an optional pending plan identifier, present only while a scheduled change waits for renewal.
- **FR-018**: The new behaviour MUST be covered by automated tests, and the project's test and type-check commands MUST pass.

### Key Entities *(include if feature involves data)*

- **Subscription**: one customer's paid or trial plan for seats; holds current plan, status, seat count, current period dates, optional trial end and optional pending plan.
- **Plan**: a purchasable tier with price per seat, billing interval and maximum seats.
- **Change result**: the outcome of a plan change request, either a success (new subscription, charge, effective timing) or a refusal with one reason.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Every rule in the ticket (upgrade proration, downgrade scheduling, interval switch, trial change, pending replacement and cancellation, refusals, renewal) has at least one automated check that asserts the exact expected amount, reason or date.
- **SC-002**: The proration charge is correct to the cent for at least the first, middle and last day of a period in automated checks.
- **SC-003**: The project's full test suite and type check complete successfully with zero failures.
- **SC-004**: No existing automated check changes its expected result after the feature is added.

## Assumptions

- The plan catalogue passed in by callers is the source of truth for prices, intervals and seat limits; no plan data is hard-coded in the new behaviour.
- The caller supplies a valid ISO date inside the current billing period; the feature does not validate that the date is inside the period.
- Charges are calculated and reported only; collecting payment is outside this feature.
- Money values are whole cents and dates are UTC calendar dates, as already defined by the subscription module.
- "Same billing interval" means both plans have the same interval value (month or year).
- Changes to the subscription's seat count are out of scope.
- Refusals are reported as results, not as thrown errors.
