# subscription-plan-change Specification

## Purpose

Lets a customer move an existing seat-based subscription to another plan in the middle of a billing period, with
clear rules for proration, scheduled downgrades, pending changes, trials and renewal.

## Requirements

### Requirement: Immediate upgrade with proration
A move to a plan with a higher price per seat on the same billing interval SHALL apply immediately. The charge SHALL be
(new price per seat − old price per seat) × seats × unused days ÷ days in the period, rounded to the nearest cent with
halves rounded up. Unused days SHALL include the current day. The period start and end dates SHALL NOT change.

#### Scenario: Upgrade on the first day of the period
- **WHEN** a monthly subscription with 3 seats on a 31-day period moves from a 900 cent plan to a 2400 cent plan on the first day of the period
- **THEN** the change is applied now, the charge is 4500 cents, and the period dates stay the same

#### Scenario: Upgrade in the middle of the period
- **WHEN** the same subscription moves to the 2400 cent plan 10 days before the period end, counting today as unused
- **THEN** the charge is 3 × 1500 × 10 ÷ 31 rounded half up, which is 1452 cents

#### Scenario: Half cent rounds up
- **WHEN** the prorated amount is exactly half a cent
- **THEN** the charge is rounded up to the next cent

### Requirement: Downgrade is scheduled and never refunded
A move to a plan with a lower or equal price per seat on the same billing interval SHALL NOT be applied now and SHALL
NOT produce a refund. The subscription SHALL stay on its current plan, record the requested plan as the pending plan,
and report a charge of 0 with effective timing `renewal`.

#### Scenario: Downgrade during the period
- **WHEN** a customer on a 2400 cent plan asks for a 900 cent plan during the period
- **THEN** the subscription keeps its current plan, its pending plan is the 900 cent plan, the charge is 0 and the effective timing is `renewal`

### Requirement: Interval switch is scheduled
A switch between monthly and annual billing SHALL always be scheduled for the renewal, even when the new price per seat
is higher. The result SHALL be the same as for a scheduled downgrade.

#### Scenario: Monthly to annual with a higher price
- **WHEN** a monthly subscription asks for an annual plan with a higher price per seat
- **THEN** the change is scheduled for the renewal, the charge is 0, and the pending plan is the annual plan

### Requirement: At most one pending change
A subscription SHALL have at most one pending plan. A new scheduled change SHALL replace the existing pending plan. An
immediate upgrade SHALL remove any pending plan. Asking for the plan that is already pending SHALL be refused as
`same_plan`.

#### Scenario: Scheduled change replaces the pending one
- **WHEN** a subscription has a pending downgrade and the customer schedules a different downgrade
- **THEN** only the new plan is pending

#### Scenario: Upgrade clears the pending change
- **WHEN** a subscription has a pending downgrade and the customer upgrades immediately
- **THEN** the upgrade is applied with proration and the subscription has no pending plan

#### Scenario: Requesting the pending plan again
- **WHEN** a subscription already has a pending plan and the customer asks for that same plan
- **THEN** the request is refused with `same_plan`

### Requirement: Same plan cancels a pending change
Asking for the plan the subscription is already on SHALL be refused as `same_plan`. If a change is pending, asking for
the current plan SHALL instead cancel the pending change: the request succeeds with a charge of 0, effective timing
`now`, and a returned subscription without a pending plan.

#### Scenario: Same plan with nothing pending
- **WHEN** an active subscription asks for the plan it is already on and no change is pending
- **THEN** the request is refused with `same_plan`

#### Scenario: Same plan cancels the pending change
- **WHEN** a subscription has a pending downgrade and the customer asks for its current plan
- **THEN** the request succeeds with a charge of 0, effective timing `now`, and no pending plan

### Requirement: Cancelled and past-due subscriptions cannot change plan
A subscription whose status is cancelled or past due SHALL NOT change plan. The request SHALL be refused as `not_allowed`.

#### Scenario: Past-due subscription
- **WHEN** a past-due subscription asks for another plan
- **THEN** the request is refused with `not_allowed` and the subscription is unchanged

### Requirement: Trial changes are free and immediate
While a subscription is trialing, every plan change SHALL apply immediately at a charge of 0, whatever the direction and
the billing interval. The trial end and the period dates SHALL NOT move, and a trialing subscription SHALL NOT have a
pending plan.

#### Scenario: Monthly trial moves to annual
- **WHEN** a trialing monthly subscription asks for an annual plan
- **THEN** the change is applied now, the charge is 0, the trial end and period dates are unchanged, and there is no pending plan

### Requirement: Seat limit applies to every change
If the subscription has more seats than the requested plan allows, the change SHALL be refused as `too_many_seats`. This
applies to immediate changes, scheduled changes and trials alike.

#### Scenario: Scheduled downgrade above the seat limit
- **WHEN** a subscription with 10 seats asks for a plan that allows 3 seats, scheduled or during a trial
- **THEN** the request is refused with `too_many_seats` and the subscription is unchanged

### Requirement: Order of refusal reasons
When several refusals apply, the request SHALL report the first applicable reason in this order: `unknown_plan`,
`not_allowed`, `same_plan`, `too_many_seats`.

#### Scenario: Unknown plan on a cancelled subscription
- **WHEN** a cancelled subscription asks for a plan id that does not exist
- **THEN** the request is refused with `unknown_plan`

### Requirement: Plan change does not modify its input
A plan change SHALL return a new subscription object and SHALL NOT modify the subscription it was given.

#### Scenario: Input is unchanged after an upgrade
- **WHEN** an upgrade is applied
- **THEN** the subscription passed in still has its original plan and no pending plan

### Requirement: Renewal applies the pending plan
When a subscription with a pending plan is renewed, the new period SHALL run on the pending plan. The new period length
SHALL follow the pending plan's billing interval. The charge SHALL be the pending plan's price per seat times the seats.
The renewed subscription SHALL NOT have a pending plan.

#### Scenario: Renewal of a scheduled annual switch
- **WHEN** a monthly subscription with 4 seats and a pending annual plan at 24000 cents per seat is renewed
- **THEN** the new period lasts one year, the charge is 96000 cents, the plan is the annual plan, and there is no pending plan

#### Scenario: Renewal without a pending plan
- **WHEN** a subscription without a pending plan is renewed
- **THEN** the renewal behaves as before: the plan and interval stay the same and the charge is the plan price times seats
