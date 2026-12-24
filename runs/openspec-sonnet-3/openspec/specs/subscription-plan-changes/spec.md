# subscription-plan-changes Specification

## Purpose

Lets a customer move a seat-based subscription to another plan during a billing period, with defined charges, timing and refusals.

## Requirements

### Requirement: Result of a plan change
A plan change SHALL return either success, with a new subscription, the charge in cents and whether it takes effect now or at renewal, or a refusal with a reason. It MUST NOT modify the subscription it was given.

#### Scenario: Input is left untouched
- **WHEN** any plan change succeeds
- **THEN** the original subscription is unchanged and the result holds a different object

### Requirement: Refusals and their order
A change SHALL be refused with the first applicable of: `unknown_plan`, `not_allowed`, `same_plan`, `too_many_seats`.

#### Scenario: Unknown plan
- **WHEN** the requested plan does not exist, even on a cancelled subscription
- **THEN** the reason is `unknown_plan`

#### Scenario: Cancelled or past due
- **WHEN** the subscription is cancelled or past due, even when asking for its current plan
- **THEN** the reason is `not_allowed`

#### Scenario: Current plan with nothing pending
- **WHEN** the current plan is requested and no change is pending
- **THEN** the reason is `same_plan`, even if the seats exceed the plan limit

#### Scenario: Too many seats
- **WHEN** the subscription has more seats than the requested plan allows, for an immediate change, a scheduled change or a trial
- **THEN** the reason is `too_many_seats`

#### Scenario: Seats at the limit
- **WHEN** the seats equal the requested plan's limit
- **THEN** the change is accepted

### Requirement: Immediate prorated upgrade
For an active subscription, a move to a higher price per seat on the same interval SHALL apply now, keep the period dates and remove any pending change. The charge is (new price - old price) x seats x unused days / days in period, rounded to the nearest cent, half up. Unused days include today.

#### Scenario: Mid-period upgrade
- **WHEN** 4 seats move from 2400 to 4900 on 2026-03-16 in the period 2026-03-01 to 2026-04-01
- **THEN** the charge is 5161 and the change takes effect now

#### Scenario: First day
- **WHEN** the upgrade happens on the first day of the period
- **THEN** the charge is the full price difference times seats

#### Scenario: Exactly half a cent
- **WHEN** the prorated amount ends in exactly half a cent
- **THEN** it is rounded up

### Requirement: Scheduled changes
For an active subscription, a move to a lower or equal price per seat on the same interval, or any switch between monthly and annual billing, SHALL be scheduled: the plan stays, the pending plan is recorded, the charge is 0 and the change takes effect at renewal.

#### Scenario: Downgrade
- **WHEN** a lower or equally priced plan on the same interval is requested
- **THEN** it becomes the pending plan with charge 0

#### Scenario: Interval switch with a higher price
- **WHEN** a monthly subscription asks for a more expensive annual plan
- **THEN** it is scheduled, not charged

### Requirement: Single pending change
A subscription SHALL have at most one pending change. A new scheduled change replaces it, and asking for the pending plan is `same_plan`.

#### Scenario: Replace
- **WHEN** another scheduled change is requested
- **THEN** it replaces the pending plan

#### Scenario: Repeat
- **WHEN** the pending plan is requested again
- **THEN** the reason is `same_plan`

### Requirement: Cancelling a pending change
When a change is pending, asking for the current plan SHALL cancel it: success, charge 0, effective now, no pending plan. The seat limit of the current plan still applies.

#### Scenario: Cancel
- **WHEN** the current plan is requested while a change is pending
- **THEN** the pending plan is removed

#### Scenario: Seats over the current limit
- **WHEN** the seats exceed the current plan's limit and the current plan is requested
- **THEN** the reason is `too_many_seats`

### Requirement: Changes during a trial
While trialing, every accepted change SHALL apply now with charge 0, without moving the trial end or period dates, and leaving no pending change.

#### Scenario: Any direction or interval
- **WHEN** a trialing subscription moves to a more expensive, cheaper or other-interval plan
- **THEN** the plan changes immediately with charge 0

### Requirement: Renewal applies a pending change
Renewal SHALL apply a pending change: the new period runs on the pending plan with that plan's interval, the charge is its price x seats, and no pending plan remains.

#### Scenario: Monthly to annual
- **WHEN** a monthly subscription with a pending annual plan renews
- **THEN** the new period lasts one year, the annual price is charged and the pending plan is cleared
