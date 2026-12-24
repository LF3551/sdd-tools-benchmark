# subscription-plan-changes Specification

## Purpose

Lets a customer move a subscription to another plan during a billing period, without refunds.

## Requirements

### Requirement: Upgrades apply immediately with a prorated charge
A move to a plan with a higher yearly price per seat (monthly price times 12) SHALL apply on the day of the request, keep the current billing period and drop any waiting change. The charge SHALL be the difference of the yearly prices, times seats, times the share of a year left in the period, rounded to whole cents. The share is remaining days over period days, divided by the current plan's periods per year.

#### Scenario: Mid-period upgrade
- **WHEN** 4 seats move from team-month (2400) to business-month (4900) on 2026-03-16 in the period 2026-03-01 to 2026-04-01
- **THEN** the plan is business-month at once and the charge is 5161 cents

#### Scenario: Upgrade to another interval
- **WHEN** a monthly subscription upgrades to a yearly plan with a higher yearly price
- **THEN** the period end is unchanged, and the next renewal starts a yearly period at the yearly price

### Requirement: Other changes wait for renewal
A move to a plan with an equal or lower yearly price per seat SHALL leave the current plan in place, charge nothing, refund nothing and record the new plan as waiting, replacing an earlier waiting change.

#### Scenario: Downgrade
- **WHEN** a business-month subscription moves to team-month
- **THEN** it stays on business-month, team-month is waiting and the charge is 0

### Requirement: A waiting change can be withdrawn
Requesting the current plan while a change is waiting SHALL remove the waiting change and charge nothing.

#### Scenario: Keep the current plan
- **WHEN** the current plan is requested while team-month is waiting
- **THEN** no change is waiting

### Requirement: Renewal applies a waiting change
Renewal SHALL move the subscription to the waiting plan before setting the new period and charge, and clear the waiting change.

#### Scenario: Renew after a downgrade
- **WHEN** a subscription with team-month waiting renews with 4 seats
- **THEN** it is on team-month, the charge is 9600 and nothing is waiting

### Requirement: Trials change without charge
During a trial any change to another plan SHALL apply immediately with a charge of 0.

#### Scenario: Change during trial
- **WHEN** a trialing subscription changes plan
- **THEN** the new plan applies, it stays trialing and the charge is 0

### Requirement: Invalid changes are rejected
The system MUST reject, leaving the subscription unchanged: an unknown plan; the current plan with no waiting change; a cancelled subscription; a plan allowing fewer seats than the subscription has; an upgrade while past due; an upgrade dated outside the current period (start included, end excluded).

#### Scenario: Too many seats
- **WHEN** a subscription with 4 seats requests starter-month (max 3)
- **THEN** an error is raised

#### Scenario: Date after the period
- **WHEN** an upgrade is dated on the period end
- **THEN** an error is raised
