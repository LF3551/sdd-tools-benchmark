# Feature Specification: Mid-Period Plan Change

**Feature Branch**: `001-mid-period-plan-change`

**Created**: 2026-12-24

**Status**: Draft

**Input**: User description: "BILL-214: Let customers change their plan in the middle of a billing period.
Customers keep asking support to move them to another plan without waiting for the renewal date. Add
this to the subscription module. Add `changePlan(sub, newPlanId, today, plans)` to
`src/subscriptions.ts`. Upgrades should apply right away and charge the prorated difference.
Downgrades should wait for the renewal, we do not refund. `renew` has to apply a waiting change. Done
when the new behaviour is covered by tests in `tests/`, and `npm test` and `npm run typecheck` pass."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Upgrade right away (Priority: P1)

A customer on a cheaper plan moves to a more expensive one in the middle of a period. They get the
new plan immediately and pay only the difference for the time that is left.

**Why this priority**: It is the request customers make to support and it brings revenue.

**Independent Test**: Upgrade an active subscription halfway through its period and check the new
plan is in effect and the charge equals the difference for the remaining days.

**Acceptance Scenarios**:

1. **Given** an active Team monthly subscription with 4 seats for 1 March to 1 April, **When** it is
   changed to Business monthly on 17 March (15 of 31 days left), **Then** Business applies at once,
   the period is unchanged and the charge is 4839 cents.
2. **Given** the same subscription, **When** it is changed on 1 March, **Then** the charge is the
   full difference, 10000 cents.
3. **Given** an active Team monthly subscription, **When** it is changed to Business annual on 17
   March, **Then** a new annual period starts that day and the charge is the annual price less the
   unused part of the month already paid.
4. **Given** a trialing subscription, **When** it is upgraded, **Then** the new plan applies at once
   with no charge and the trial dates are unchanged.

---

### User Story 2 - Downgrade at renewal (Priority: P2)

A customer moves to a cheaper plan. They keep what they paid for until the period ends, and the
cheaper plan starts and is charged at renewal. Nothing is refunded.

**Why this priority**: Required by the request and protects against refunds, but saves support less
time than upgrades.

**Independent Test**: Request a downgrade, check nothing is charged and the current plan stays, then
renew and check the new plan and price.

**Acceptance Scenarios**:

1. **Given** an active Business monthly subscription, **When** it is changed to Team monthly,
   **Then** the plan stays Business, the change is recorded as waiting and the charge is 0.
2. **Given** a waiting change, **When** the subscription renews, **Then** the new plan applies, the
   new period uses the new plan's length, its price is charged and nothing is waiting any more.
3. **Given** an active annual subscription, **When** a monthly plan is requested, **Then** it waits
   for renewal whatever its price.

---

### User Story 3 - Revise or withdraw a waiting change (Priority: P3)

A customer who has a downgrade waiting changes their mind: they keep the current plan, pick another
downgrade, or upgrade instead.

**Why this priority**: Prevents a stale request from being applied, without support involvement.

**Independent Test**: Record a waiting change, make a second request, and check only the latest
request takes effect at renewal.

**Acceptance Scenarios**:

1. **Given** a waiting change, **When** the current plan is requested again, **Then** the waiting
   change is removed and nothing is charged.
2. **Given** a waiting change, **When** another downgrade is requested, **Then** it replaces the
   first.
3. **Given** a waiting change, **When** an upgrade is made, **Then** the upgrade applies and nothing
   is waiting.

### Edge Cases

- The requested plan does not exist, or is the current plan with nothing waiting: rejected.
- The subscription's seats exceed the new plan's seat limit: rejected, both now and at renewal.
- The subscription is cancelled: rejected.
- The subscription has an unpaid balance (past due): an immediate upgrade is rejected; a change that
  waits for renewal is accepted.
- The date is malformed, before the period start, or on/after the period end: rejected. On the end
  date the renewal is due first.
- The last day of a period: one day of difference is charged.
- A plan with the same price per unit of time as the current one is not an upgrade and waits.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST let a caller request a change of a subscription to another plan on a
  given date, returning the resulting subscription and the amount to charge now.
- **FR-002**: A change MUST count as an upgrade when the new plan's price per seat, expressed per
  month (annual price divided by 12), is higher than the current plan's and the billing length does
  not get shorter.
- **FR-003**: An upgrade with the same billing length MUST apply immediately, keep the period dates,
  and charge the price difference for all seats multiplied by the share of the period remaining
  (counted in whole days, including the change date), rounded once to the nearest cent.
- **FR-004**: An upgrade from monthly to annual billing MUST apply immediately, start a new annual
  period on the change date, and charge the new annual price for all seats less the unused part of
  the current month.
- **FR-005**: Every other change to a different plan (downgrade, equal price, or shorter billing
  length) MUST be recorded as waiting, leave the current plan and dates unchanged, and charge 0.
- **FR-006**: During a trial, an upgrade MUST apply immediately with a charge of 0 and unchanged
  dates, including a move from annual to monthly, since nothing has been paid. Whether it is an
  upgrade is decided by price per month alone.
- **FR-007**: Renewal MUST apply a waiting change: move to the new plan, set the period by its
  billing length, charge its price, and clear the waiting change.
- **FR-008**: A newer request MUST replace a waiting change; requesting the current plan MUST
  withdraw it with a charge of 0; an immediate upgrade MUST clear it.
- **FR-009**: The system MUST reject, with a message naming the problem: an unknown plan, the current
  plan when nothing is waiting, a seat count above the new plan's limit, a cancelled subscription, an
  immediate upgrade while past due, and a date that is malformed or outside the current period.
- **FR-010**: Requests MUST NOT alter the subscription passed in, and renewal of a subscription with
  nothing waiting MUST behave as before.

### Key Entities

- **Plan**: what a customer buys: price per seat per period, billing length, seat limit.
- **Subscription**: a customer's plan, seats, status, current period, and optionally the plan that is
  waiting to take effect at renewal.
- **Plan change result**: the subscription after the request and the amount to charge now.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A plan change needs one request and no manual calculation by support.
- **SC-002**: 100% of upgrade charges match the documented proration to the cent.
- **SC-003**: No request ever produces a negative amount or a refund.
- **SC-004**: 100% of waiting changes are applied at the next renewal.

## Assumptions

- Nobody was available to answer questions, so the following were decided by the developer.
- Plans are compared by price per month, so moving from Team monthly to Team annual (cheaper per
  month) waits for renewal.
- Moving from annual to monthly billing always waits, because applying it now would forfeit prepaid
  time or require a refund.
- The change date counts as a day on the new plan.
- A monthly-to-annual upgrade restarts the period, since the old monthly period cannot carry an
  annual price.
- Past-due customers may schedule a downgrade but not take an immediate upgrade.
- Collecting the returned amount is the caller's job; changing seat counts and cancelling are out of
  scope.
- The existing month-end date arithmetic of renewal is unchanged.
