# subscription-plan-changes Specification

## Purpose

Lets customers move a subscription to another plan during a billing period, with defined charges, timing and refusals.

## Requirements

### Requirement: Plan change result
A plan change SHALL take a subscription, a plan id, today's UTC date inside the current period and the plan list. On success it SHALL return a new subscription, the charge in cents and whether it takes effect `now` or at `renewal`; on refusal only a reason. It MUST NOT modify the given subscription.

#### Scenario: Input is left untouched
- **WHEN** any plan change is requested
- **THEN** the given subscription is unchanged and a successful result holds a different object

### Requirement: Immediate prorated upgrade
For an active subscription, a plan with a higher price per seat on the same interval SHALL apply immediately, keeping the period dates. The charge SHALL be (new price − old price) × seats × unused days ÷ days in period, rounded to the nearest cent, half up, where unused days include today.

#### Scenario: Mid-period upgrade
- **WHEN** 4 seats move from 2400 to 4900 on 2026-03-16 in the period 2026-03-01 to 2026-04-01
- **THEN** the plan changes now and the charge is 5161

#### Scenario: First day of period
- **WHEN** the upgrade is made on the first day of the period
- **THEN** the charge is the full price difference times seats

#### Scenario: Half a cent
- **WHEN** the exact amount ends in half a cent
- **THEN** the charge is rounded up

### Requirement: Scheduled changes
For an active subscription, a plan with a lower or equal price per seat on the same interval, or any plan on the other interval, SHALL be scheduled: the current plan stays, the pending plan is set, the charge is 0 and it takes effect at `renewal`. Nothing is refunded.

#### Scenario: Downgrade
- **WHEN** an active subscription asks for a cheaper or equally priced plan on the same interval
- **THEN** the plan is pending, the charge is 0 and it takes effect at renewal

#### Scenario: Monthly to annual
- **WHEN** a monthly subscription asks for a more expensive annual plan
- **THEN** the change is scheduled, not charged

#### Scenario: Annual to monthly
- **WHEN** an annual subscription asks for a monthly plan
- **THEN** the change is scheduled

### Requirement: Single pending change
A subscription SHALL have at most one pending change. A new scheduled change replaces it, an immediate upgrade removes it, and asking for the current plan cancels it with charge 0, effective `now`.

#### Scenario: Replace
- **WHEN** another scheduled change is requested while one is pending
- **THEN** the new plan replaces the pending one

#### Scenario: Upgrade clears
- **WHEN** an immediate upgrade is made while a change is pending
- **THEN** the result has no pending plan

#### Scenario: Cancel pending
- **WHEN** the current plan is requested while a change is pending
- **THEN** the call succeeds, charges 0, takes effect now and has no pending plan

### Requirement: Trial changes
While trialing, every change SHALL apply immediately and free, whatever the direction or interval. Trial end and period dates stay, and no change is left pending.

#### Scenario: Trial change to annual or cheaper plan
- **WHEN** a trialing subscription asks for any other plan that allows its seats
- **THEN** the plan changes now with charge 0 and the same trial end and period dates

### Requirement: Refusals
A change SHALL be refused with the first that applies of: `unknown_plan`; `not_allowed` (cancelled or past due); `same_plan` (the pending plan, or the current plan with nothing pending); `too_many_seats` (more seats than the requested plan allows, for immediate, scheduled and trial changes).

#### Scenario: Check order
- **WHEN** several refusals apply
- **THEN** the earliest in the order is reported

#### Scenario: Seats equal the maximum
- **WHEN** seats equal the requested plan's maximum
- **THEN** the change is not refused for seats

### Requirement: Renewal applies pending change
Renewal SHALL apply a pending change: the new period runs on the pending plan with that plan's interval length, the charge is its price × seats, and the renewed subscription has no pending plan.

#### Scenario: Renew into annual
- **WHEN** a monthly subscription with a pending annual plan renews
- **THEN** it is on the annual plan for one year, charged the annual price × seats, with no pending plan
