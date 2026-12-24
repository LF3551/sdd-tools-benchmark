# subscription-plan-changes Specification

## Purpose

Lets a customer move a subscription to another plan, either immediately for upgrades or at the next renewal.

## Requirements

### Requirement: Upgrades apply immediately with a prorated charge
A change to a plan with the same billing interval and a higher seat price SHALL apply at once, keep the period dates, and charge the price difference times seats times the share of days left in the period (today counts as left), rounded to whole cents. It SHALL discard any waiting change.

#### Scenario: Upgrade in the middle of a period
- **WHEN** 4 seats move from a 2400 to a 4900 monthly plan on 2026-03-17 in the period 2026-03-01 to 2026-04-01
- **THEN** the plan changes now and 4839 cents are charged

#### Scenario: Upgrade on the first day
- **WHEN** the same upgrade happens on 2026-03-01
- **THEN** 10000 cents are charged

#### Scenario: Upgrade during a trial
- **WHEN** a trialing subscription is upgraded
- **THEN** the plan changes now and nothing is charged

### Requirement: Other plan changes wait for the renewal
A change that is not an upgrade, including any change of billing interval, SHALL be recorded as waiting, leave the current plan and period as they are, and charge and refund nothing. A later change SHALL replace the waiting one.

#### Scenario: Downgrade
- **WHEN** a business monthly subscription moves to team monthly
- **THEN** the plan stays business, team is waiting, and 0 cents are charged

#### Scenario: Interval change
- **WHEN** a monthly subscription moves to an annual plan
- **THEN** the annual plan is waiting and 0 cents are charged

#### Scenario: Keeping the current plan
- **WHEN** the current plan is requested while another plan is waiting
- **THEN** the waiting change is removed and 0 cents are charged

### Requirement: Renewal applies a waiting change
Renewal SHALL move the subscription to the waiting plan, use that plan's price and interval for the new period, and clear the waiting change.

#### Scenario: Renewal with a waiting annual plan
- **WHEN** a subscription with a waiting annual plan renews
- **THEN** it is on the annual plan, the new period is one year long and the annual price times seats is charged

### Requirement: Invalid plan changes are rejected
The system SHALL reject, without changing the subscription: a cancelled subscription; an unknown plan; the current plan when nothing is waiting; a plan whose seat limit is below the seat count; a date that is invalid or outside the current period; an upgrade while payment is past due.

#### Scenario: Too many seats
- **WHEN** a subscription with 4 seats moves to a plan limited to 3 seats
- **THEN** the change is rejected

#### Scenario: Period already over
- **WHEN** the change is dated on the period end date
- **THEN** the change is rejected

#### Scenario: Past due upgrade
- **WHEN** a past due subscription asks for an upgrade
- **THEN** the change is rejected
