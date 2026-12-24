# subscription-plan-changes Specification

## Purpose
Lets customers move a subscription to another plan during a billing period, with defined charging, scheduling and refusal behaviour.

## Requirements

### Requirement: Plan change result
A plan change SHALL return either a success with the new subscription, the charge in cents and whether it takes effect `now` or at `renewal`, or a refusal with a reason. It MUST NOT modify the subscription it was given.

#### Scenario: Input is left untouched
- **WHEN** any plan change is requested
- **THEN** the given subscription object is unchanged and a successful result holds a different object

### Requirement: Immediate upgrade
For an active subscription, a move to a plan with a higher price per seat on the same interval SHALL apply now, keep the period dates, remove any pending change and charge (new price - old price) x seats x unused days / period days, rounded to the nearest cent, half up. Unused days include today.

#### Scenario: Upgrade in the middle of the period
- **WHEN** a 4-seat `team-month` subscription for 2026-03-01 to 2026-04-01 changes to `business-month` on 2026-03-16
- **THEN** the plan is `business-month` now and the charge is 5161

#### Scenario: Upgrade on the first day
- **WHEN** the same change is made on 2026-03-01
- **THEN** the charge is the full difference, 10000

#### Scenario: Half a cent rounds up
- **WHEN** the unrounded charge ends in exactly half a cent
- **THEN** the charge is rounded up

#### Scenario: Upgrade removes a pending change
- **WHEN** an upgrade is requested while a change is pending
- **THEN** the result has no pending change

### Requirement: Scheduled downgrade
For an active subscription, a move to a plan with a lower or equal price per seat on the same interval SHALL be scheduled: the plan stays, the requested plan becomes pending, the charge is 0 and it takes effect at `renewal`. Nothing is refunded.

#### Scenario: Downgrade
- **WHEN** a `business-month` subscription changes to `team-month`
- **THEN** it stays on `business-month` with `team-month` pending and charge 0

#### Scenario: Equal price
- **WHEN** the requested plan costs the same per seat on the same interval
- **THEN** the change is scheduled

### Requirement: Interval switch is scheduled
For an active subscription, a switch between monthly and annual billing SHALL always be scheduled for the renewal with charge 0, even when the new price is higher.

#### Scenario: Monthly to annual
- **WHEN** a `team-month` subscription changes to `business-year`
- **THEN** `business-year` is pending and the charge is 0

#### Scenario: Annual to monthly
- **WHEN** a `team-year` subscription changes to `business-month`
- **THEN** `business-month` is pending and the charge is 0

### Requirement: Single pending change
A subscription SHALL have at most one pending change. A new scheduled change replaces the old one. Requesting the current plan while a change is pending SHALL cancel it, succeeding with charge 0, effective `now` and no pending change.

#### Scenario: Replacement
- **WHEN** a second scheduled change is requested
- **THEN** only the newer plan is pending

#### Scenario: Cancelling the pending change
- **WHEN** the current plan is requested while a change is pending
- **THEN** the change succeeds now with charge 0 and no pending change

### Requirement: Trial changes are immediate and free
While trialing, every accepted change SHALL apply now with charge 0, whatever its direction or interval, without moving the trial end or period dates, and without leaving a pending change.

#### Scenario: Trial switches to annual
- **WHEN** a trialing `team-month` subscription changes to `business-year`
- **THEN** the plan is `business-year` now, the charge is 0 and all dates are unchanged

#### Scenario: Trial downgrades
- **WHEN** a trialing `team-month` subscription changes to `starter-month` with 3 seats
- **THEN** the plan is `starter-month` now with charge 0

### Requirement: Refused changes
A change SHALL be refused with the first that applies of: `unknown_plan` (requested plan does not exist), `not_allowed` (cancelled or past due), `same_plan` (the pending plan, or the current plan with nothing pending), `too_many_seats` (more seats than the requested plan allows, for immediate, scheduled and trial changes).

#### Scenario: Unknown plan wins over status
- **WHEN** a cancelled subscription requests a plan that does not exist
- **THEN** the reason is `unknown_plan`

#### Scenario: Status wins over same plan
- **WHEN** a cancelled or past-due subscription requests its current plan
- **THEN** the reason is `not_allowed`

#### Scenario: Already pending
- **WHEN** the pending plan is requested again
- **THEN** the reason is `same_plan`

#### Scenario: Same plan wins over seats
- **WHEN** the current plan is requested with nothing pending and seats above its limit
- **THEN** the reason is `same_plan`

#### Scenario: Seat limit
- **WHEN** a 4-seat subscription requests a plan allowing 3 seats
- **THEN** the reason is `too_many_seats`

#### Scenario: Seat limit is inclusive
- **WHEN** the seats equal the requested plan's limit
- **THEN** the change is accepted

### Requirement: Renewal applies a pending change
Renewing a subscription with a pending change SHALL start the period on the pending plan, with the pending plan's interval as its length, charge its price x seats, and leave no pending change.

#### Scenario: Renewal into annual
- **WHEN** a 4-seat subscription with `team-year` pending and period end 2026-04-01 renews
- **THEN** it is on `team-year` for 2026-04-01 to 2027-04-01, charged 96000, with no pending change
