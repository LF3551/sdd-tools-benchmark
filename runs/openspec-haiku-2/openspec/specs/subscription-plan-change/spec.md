# subscription-plan-change Specification

## Purpose

Lets customers move a seat-based subscription to another plan during a billing period, with prorated charges for
upgrades and scheduled changes for downgrades and billing interval switches.

## Requirements

### Requirement: Change result
`changePlan` SHALL return a `ChangeResult`. On success it SHALL contain the new subscription, the charge in cents and
`effective` set to `'now'` or `'renewal'`. On refusal it SHALL contain `ok: false` and one `reason` among
`unknown_plan`, `not_allowed`, `same_plan`, `too_many_seats`. It SHALL NOT modify the subscription it was given.

#### Scenario: Input is not modified
- **WHEN** `changePlan` is called with a subscription and a valid new plan
- **THEN** the returned subscription is a new object and the original subscription is unchanged

#### Scenario: Unknown plan is refused
- **WHEN** the new plan id is not in the plan list
- **THEN** the result is `ok: false` with reason `unknown_plan`

### Requirement: Order of refusals
When several refusals apply, the result SHALL report the first applicable reason in this order: `unknown_plan`,
`not_allowed`, `same_plan`, `too_many_seats`.

#### Scenario: Cancelled subscription to unknown plan
- **WHEN** a cancelled subscription asks for an unknown plan
- **THEN** the result reason is `unknown_plan`

#### Scenario: Past-due subscription to its own plan
- **WHEN** a past-due subscription asks for its current plan
- **THEN** the result reason is `not_allowed`

### Requirement: Upgrade applies immediately
A move to a plan with a higher price per seat on the same billing interval SHALL apply immediately. The subscription
SHALL take the new plan, the period start and end dates SHALL stay the same, `effective` SHALL be `'now'`, and the
charge SHALL be the prorated price difference: (new price per seat − old price per seat) × seats × unused days ÷ days
in the period, rounded to the nearest cent with halves rounded up. Unused days SHALL include the change day.

#### Scenario: Change on the first day of the period
- **WHEN** a Team monthly subscription with 4 seats on 2026-03-01 upgrades to Business monthly, period 2026-03-01 to 2026-04-01
- **THEN** the charge is 10000 cents, `effective` is `'now'`, and the period dates are unchanged

#### Scenario: Change mid-period
- **WHEN** a Starter monthly subscription with 2 seats on 2026-03-16 upgrades to Team monthly, period 2026-03-01 to 2026-04-01
- **THEN** the charge is 1500 × 2 × 16 ÷ 31 rounded half up, which is 1548 cents

#### Scenario: Rounding of a half cent
- **WHEN** the exact prorated charge is x.5 cents
- **THEN** the charge is rounded up to the next whole cent

### Requirement: Downgrade is scheduled without refund
A move to a plan with a lower or equal price per seat on the same billing interval SHALL NOT be charged or refunded
now. The subscription SHALL keep its current plan, `pendingPlanId` SHALL be set to the new plan, the charge SHALL be 0
and `effective` SHALL be `'renewal'`.

#### Scenario: Downgrade to a cheaper plan
- **WHEN** a Business monthly subscription asks for Team monthly
- **THEN** the subscription keeps `planId` business-month, `pendingPlanId` is team-month, the charge is 0 and `effective` is `'renewal'`

#### Scenario: Equal price per seat
- **WHEN** a plan change on the same interval has the same price per seat as the current plan
- **THEN** the change is scheduled for the renewal, not applied immediately

### Requirement: Interval switch is scheduled
A switch between monthly and annual billing SHALL always be scheduled for the renewal, even when the new price per seat
is higher. The result SHALL be the same as for a downgrade: charge 0, `effective` `'renewal'`, `pendingPlanId` set.

#### Scenario: Monthly to annual with a higher price
- **WHEN** a Team monthly subscription asks for Business annual
- **THEN** the charge is 0, `effective` is `'renewal'` and `pendingPlanId` is business-year

#### Scenario: Annual to monthly with a lower price
- **WHEN** a Team annual subscription asks for Starter monthly
- **THEN** the change is scheduled for the renewal with charge 0

### Requirement: At most one pending change
A subscription SHALL have at most one pending change. A new scheduled change SHALL replace an existing pending change.
An immediate upgrade SHALL remove any pending change so that the returned subscription has no `pendingPlanId`.

#### Scenario: Scheduled change replaces a pending change
- **WHEN** a subscription with pending plan team-month asks for starter-month, which is a downgrade
- **THEN** the returned `pendingPlanId` is starter-month

#### Scenario: Upgrade removes a pending change
- **WHEN** a subscription with pending plan starter-month asks for business-month, which is an upgrade
- **THEN** the change applies immediately with the prorated charge and the returned subscription has no `pendingPlanId`

#### Scenario: Asking for the pending plan
- **WHEN** a subscription with pending plan team-month asks for team-month again
- **THEN** the result is `ok: false` with reason `same_plan`

### Requirement: Same plan
Asking for the plan the subscription is already on SHALL be refused with `same_plan`, unless a change is pending. When a
change is pending, asking for the current plan SHALL cancel the pending change: the result is successful with charge 0,
`effective` `'now'`, and the returned subscription has no `pendingPlanId`.

#### Scenario: Same plan with nothing pending
- **WHEN** an active subscription on team-month asks for team-month
- **THEN** the result is `ok: false` with reason `same_plan`

#### Scenario: Current plan cancels a pending change
- **WHEN** a subscription on team-month with pending business-month asks for team-month
- **THEN** the result is successful, the charge is 0, `effective` is `'now'` and there is no `pendingPlanId`

### Requirement: Cancelled and past-due subscriptions cannot change plan
A subscription with status `cancelled` or `past_due` SHALL be refused with `not_allowed`.

#### Scenario: Past-due upgrade
- **WHEN** a past-due subscription asks for a more expensive plan
- **THEN** the result is `ok: false` with reason `not_allowed`

### Requirement: Trial changes are free and immediate
While a subscription is `trialing`, every plan change SHALL apply immediately with charge 0 and `effective` `'now'`,
whatever the price direction and billing interval. The trial end date and the period dates SHALL NOT move. A trialing
subscription SHALL never have a pending change.

#### Scenario: Trial switches from monthly to annual
- **WHEN** a trialing Starter monthly subscription asks for Business annual
- **THEN** the subscription takes business-year, the charge is 0, `effective` is `'now'`, and `trialEnd` and the period dates are unchanged

#### Scenario: Trial downgrade
- **WHEN** a trialing Business monthly subscription asks for Team monthly
- **THEN** the change applies immediately with charge 0

### Requirement: Seat limit
If the subscription has more seats than the new plan allows (`maxSeats`), the change SHALL be refused with
`too_many_seats`. This applies to immediate changes, scheduled changes and trial changes.

#### Scenario: Downgrade below the seat count
- **WHEN** a subscription with 10 seats asks for Starter monthly, which allows 3 seats
- **THEN** the result is `ok: false` with reason `too_many_seats`

#### Scenario: Trial change below the seat count
- **WHEN** a trialing subscription with 10 seats asks for Starter monthly
- **THEN** the result is `ok: false` with reason `too_many_seats`

### Requirement: Renewal applies a pending change
`renew` SHALL start the next period on the pending plan when `pendingPlanId` is set. The period length SHALL follow the
interval of the pending plan. The charge SHALL be the pending plan's price per seat × seats. The renewed subscription
SHALL have `planId` set to the pending plan and SHALL NOT have a `pendingPlanId`.

#### Scenario: Scheduled downgrade at renewal
- **WHEN** a Business monthly subscription with 4 seats and pending team-month is renewed at period end 2026-04-01
- **THEN** the new period is 2026-04-01 to 2026-05-01, `planId` is team-month, the charge is 9600 cents and there is no `pendingPlanId`

#### Scenario: Scheduled switch to annual at renewal
- **WHEN** a Team monthly subscription with 4 seats and pending team-year is renewed at period end 2026-04-01
- **THEN** the new period is 2026-04-01 to 2027-04-01 and the charge is 96000 cents

#### Scenario: Renewal without a pending change
- **WHEN** a subscription without `pendingPlanId` is renewed
- **THEN** the renewal behaves as before this change
