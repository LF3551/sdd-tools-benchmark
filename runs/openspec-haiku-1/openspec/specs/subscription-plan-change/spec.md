# subscription-plan-change Specification

## Purpose

Lets a customer move an existing subscription to another plan in the middle of a billing period, either immediately with a prorated charge or at the next renewal without a refund.

## Requirements

### Requirement: Unknown or unusable subscriptions are refused
The system SHALL refuse a plan change when the requested plan does not exist or the subscription status is cancelled or past_due.

#### Scenario: Unknown plan
- **WHEN** a customer asks to change to a plan id that is not in the plan list
- **THEN** the change is refused with reason `unknown_plan` and the subscription is returned unchanged

#### Scenario: Cancelled subscription
- **WHEN** a cancelled subscription asks to change to any existing plan
- **THEN** the change is refused with reason `not_allowed`

#### Scenario: Past-due subscription
- **WHEN** a past_due subscription asks to change to any existing plan
- **THEN** the change is refused with reason `not_allowed`

### Requirement: Same-plan requests
The system SHALL refuse a request for the plan the subscription is already on, or the plan already pending, with reason `same_plan`. When a change is pending, a request for the current plan SHALL cancel the pending change instead.

#### Scenario: Current plan without a pending change
- **WHEN** an active subscription on plan A asks to change to plan A and no change is pending
- **THEN** the change is refused with reason `same_plan`

#### Scenario: Plan already pending
- **WHEN** a subscription on plan A with pending plan B asks to change to plan B
- **THEN** the change is refused with reason `same_plan`

#### Scenario: Current plan cancels a pending change
- **WHEN** a subscription on plan A with pending plan B asks to change to plan A
- **THEN** the change succeeds with charge 0 and effective `now`, and the returned subscription has no `pendingPlanId`

### Requirement: Seat limit applies to every change
The system SHALL refuse a plan change with reason `too_many_seats` when the subscription has more seats than the new plan allows. This applies to immediate changes, scheduled changes and changes during a trial.

#### Scenario: Immediate upgrade over the seat limit
- **WHEN** a subscription with 30 seats asks to change to a plan whose maximum is 25 seats and the change is an upgrade
- **THEN** the change is refused with reason `too_many_seats`

#### Scenario: Scheduled downgrade over the seat limit
- **WHEN** a subscription with 30 seats asks to change to a plan whose maximum is 25 seats and the change is a downgrade
- **THEN** the change is refused with reason `too_many_seats`

#### Scenario: Trial change over the seat limit
- **WHEN** a trialing subscription with 30 seats asks to change to a plan whose maximum is 25 seats
- **THEN** the change is refused with reason `too_many_seats`

### Requirement: Refusal order
The system SHALL report the first applicable refusal in this order: `unknown_plan`, `not_allowed`, `same_plan`, `too_many_seats`.

#### Scenario: Several refusals apply
- **WHEN** a cancelled subscription with 30 seats asks to change to the plan it is already on, which allows 25 seats
- **THEN** the change is refused with reason `not_allowed`

### Requirement: Immediate upgrade with prorated charge
The system SHALL apply a move to a plan with a higher price per seat on the same billing interval immediately. The charge SHALL be (new price − old price) × seats × unused days ÷ days in the period, rounded to the nearest cent with halves rounded up. Unused days SHALL include the current day. The period dates SHALL NOT change, and the result has effective `now`.

#### Scenario: Upgrade in the middle of a period
- **WHEN** an active monthly Team subscription with 4 seats in the period 2026-03-01 to 2026-04-01 upgrades to Business on 2026-03-16
- **THEN** the charge is (4900 − 2400) × 4 × 16 ÷ 31 = 5161 cents (rounded to the nearest cent, halves up), the subscription is on Business, and its periodStart and periodEnd are unchanged

#### Scenario: Upgrade on the first day of the period
- **WHEN** an active monthly Starter subscription with 2 seats in the period 2026-03-01 to 2026-04-01 upgrades to Team on 2026-03-01
- **THEN** the charge is the full difference (2400 − 900) × 2 = 3000 cents

#### Scenario: Half-cent rounds up
- **WHEN** a prorated upgrade computes exactly half a cent
- **THEN** the charge is rounded up to the next cent

#### Scenario: Immediate upgrade removes a pending change
- **WHEN** a subscription with pending plan C asks to upgrade to a plan with a higher price per seat on the same interval
- **THEN** the upgrade applies immediately and the returned subscription has no `pendingPlanId`

### Requirement: Downgrades are scheduled without refund
The system SHALL schedule a move to a plan with a lower or equal price per seat on the same billing interval for the renewal. The subscription SHALL stay on its current plan, `pendingPlanId` SHALL be set to the requested plan, the charge SHALL be 0 and the result has effective `renewal`. A new scheduled change SHALL replace any pending change.

#### Scenario: Downgrade to a cheaper plan
- **WHEN** an active Business subscription asks to move to Team on the same monthly interval
- **THEN** the subscription stays on Business, `pendingPlanId` is the Team plan id, the charge is 0 and effective is `renewal`

#### Scenario: Move to an equal price
- **WHEN** an active subscription asks to move to a different plan with the same price per seat on the same interval
- **THEN** the change is scheduled for the renewal with charge 0

#### Scenario: New scheduled change replaces the pending one
- **WHEN** a subscription with pending plan B asks to schedule a different plan on the same interval
- **THEN** the returned subscription has `pendingPlanId` set to the newly requested plan only

### Requirement: Monthly and annual switches are scheduled
The system SHALL schedule any switch between monthly and annual billing for the renewal, even when the new price per seat is higher. The charge SHALL be 0 and the result has effective `renewal`.

#### Scenario: Monthly to annual with a higher price
- **WHEN** an active monthly Team subscription asks to move to the annual Business plan
- **THEN** the subscription stays on its current plan, `pendingPlanId` is the annual Business plan id, the charge is 0 and effective is `renewal`

### Requirement: Trial changes are immediate and free
The system SHALL apply every plan change to a trialing subscription immediately with charge 0 and effective `now`, whatever the direction and the billing interval. The trial end and the period dates SHALL NOT change, and a trialing subscription SHALL never carry a `pendingPlanId`.

#### Scenario: Trial downgrade applies now
- **WHEN** a trialing Business subscription asks to move to Starter
- **THEN** the subscription is on Starter at once, the charge is 0, effective is `now`, and `trialEnd` and the period dates are unchanged

#### Scenario: Trial switch to annual applies now
- **WHEN** a trialing monthly subscription asks to move to an annual plan
- **THEN** the subscription is on the annual plan at once with charge 0 and no `pendingPlanId`

### Requirement: Renewal applies the pending change
The system SHALL, on renewal, run the new period on the pending plan when one is set. The new period length SHALL follow the pending plan's interval, the charge SHALL be the pending plan's price per seat times seats, and the renewed subscription SHALL have no `pendingPlanId`. Without a pending change, renewal behaves as before.

#### Scenario: Renewal onto a cheaper plan
- **WHEN** a Business subscription with 4 seats and pending Team plan renews at the end of its period
- **THEN** the subscription is on Team, the charge is 2400 × 4 = 9600 cents, and it has no `pendingPlanId`

#### Scenario: Renewal across an interval switch
- **WHEN** a monthly subscription with pending annual Business plan renews
- **THEN** the new period runs one year from the old period end and the charge is 49000 × seats

#### Scenario: Renewal without a pending change
- **WHEN** an active subscription without a pending change renews
- **THEN** the renewal behaves as before: the same plan runs the next period and the charge is its price times seats
