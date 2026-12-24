# Feature Specification: Mid-Period Plan Change

**Feature Branch**: `001-mid-period-plan-change`

**Created**: 2026-12-24

**Status**: Draft

**Input**: User description: "BILL-214: Let customers change their plan in the middle of a billing period. Customers keep asking support to move them to another plan without waiting for the renewal date. Add this to the subscription module. Add `changePlan(sub, newPlanId, today, plans)` to `src/subscriptions.ts`. Upgrades should apply right away and charge the prorated difference. Downgrades should wait for the renewal, we do not refund. `renew` has to apply a waiting change. Done when the new behaviour is covered by tests in `tests/`, and `npm test` and `npm run typecheck` pass."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Upgrade right away (Priority: P1)

A customer moves to a more expensive plan in the middle of a period, gets it at once and pays only
the difference for the time that is left.

**Why this priority**: This is the most common request to support and it brings revenue.

**Independent Test**: Change a mid-period active subscription to a dearer plan and check the new
plan and the exact charge.

**Acceptance Scenarios**:

1. **Given** an active Team monthly subscription, 4 seats, period 1 March to 1 April, **When** it
   changes to Business monthly on 16 March (16 of 31 days left), **Then** the plan is Business at
   once, the period dates stay, and the charge is 5161 cents.
2. **Given** the same subscription, **When** it changes on the first day of the period, **Then** the
   charge is the full difference, 10000 cents.
3. **Given** the same subscription, **When** it changes to Business annual on 16 March, **Then** the
   plan applies at once, the current period stays, and the charge is 3475 cents (the difference
   between one twelfth of the annual price and the monthly price, for 4 seats, 16/31).
4. **Given** a trialing subscription, **When** it changes plan, **Then** the change applies at once
   and nothing is charged.

---

### User Story 2 - Downgrade at renewal (Priority: P2)

A customer moves to a cheaper plan; they keep what they paid for until the period ends and the new
plan starts with the next period. Nothing is refunded.

**Why this priority**: Required by the request, and it protects revenue already collected.

**Independent Test**: Request a cheaper plan, check nothing changes now, then renew and check the
new plan, period and charge.

**Acceptance Scenarios**:

1. **Given** an active Business monthly subscription, **When** it changes to Team monthly, **Then**
   the plan is unchanged, the change is recorded as waiting, and the charge is 0.
2. **Given** a waiting change, **When** the subscription renews, **Then** the new plan applies, the
   waiting change is cleared, and the new plan's price and period length are used.
3. **Given** an annual subscription, **When** it changes to a monthly plan, **Then** the change
   waits for renewal.

---

### User Story 3 - Change one's mind (Priority: P3)

A customer with a waiting change asks for something else before the renewal.

**Why this priority**: Avoids support work, but is rarer.

**Independent Test**: With a waiting change, request the current plan, another cheaper plan, or an
upgrade and check what is left waiting.

**Acceptance Scenarios**:

1. **Given** a waiting change, **When** the customer picks their current plan, **Then** the waiting
   change is removed and nothing is charged.
2. **Given** a waiting change, **When** they pick another cheaper plan, **Then** it replaces the
   waiting one.
3. **Given** a waiting change, **When** they upgrade, **Then** the upgrade applies and the waiting
   change is removed.

### Edge Cases

- Unknown current or new plan: rejected.
- Same plan and nothing waiting: rejected.
- Cancelled subscription: rejected.
- Payment overdue (past due): rejected until the debt is settled.
- More seats than the new plan allows: rejected, for upgrades and downgrades, and again at renewal.
- Date that is not a real calendar date, or outside the current period (the end date belongs to the
  next period): rejected. A trial is not limited to the period dates.
- A second upgrade after moving from a monthly to an annual plan inside a monthly period must still
  be prorated against the monthly period.
- A change to a plan with the same yearly cost applies at once with a charge of 0.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Customers MUST be able to change the plan of a subscription during a period.
- **FR-002**: Plans MUST be compared by price per seat per year (monthly price times 12). A change is
  a downgrade if the new yearly cost is lower, or if it moves from annual to monthly billing;
  otherwise it is an upgrade.
- **FR-003**: An upgrade MUST apply at once and keep the current period dates.
- **FR-004**: An upgrade MUST charge (new price - old price, both expressed for the length of the
  current period) x seats x days left / days in period, rounded once to whole cents. The day of the
  change counts as a day left.
- **FR-005**: A downgrade MUST NOT change the current plan or refund money; it MUST be recorded as
  waiting.
- **FR-006**: Renewal MUST apply a waiting change before setting the period and the charge.
- **FR-007**: A later request MUST replace or remove the waiting change (see User Story 3).
- **FR-008**: A trialing subscription MUST switch at once with a charge of 0.
- **FR-009**: The request MUST be rejected with a clear message in each rejection case listed under
  Edge Cases.
- **FR-010**: The original subscription record MUST NOT be altered by a change or a renewal.

### Key Entities *(include if feature involves data)*

- **Subscription**: a customer's plan, seats, status and current period, now with an optional
  waiting plan.
- **Plan**: price per seat per period, billing interval, seat limit.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Customers can upgrade on any day of a period without support waiting for renewal.
- **SC-002**: 100% of upgrade charges equal the FR-004 amount to the cent.
- **SC-003**: 0 refunds or negative charges result from any plan change.
- **SC-004**: 100% of waiting changes are in effect in the period after renewal.

## Assumptions

- Seats do not change as part of a plan change.
- Taking the payment for the returned charge is handled by the existing billing flow.
- Annual-to-monthly waits for renewal because the year is already paid for.
- After a monthly-to-annual upgrade the annual billing starts at the next renewal.
- Month-end handling of period dates is existing behaviour and out of scope.
