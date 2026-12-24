# Tasks

## 1. Types

- [x] 1.1 Add optional `pendingPlanId?: string` to `Subscription` and export `ChangeResult` with the ok/reason union from the ticket; verify `npm run typecheck` passes

## 2. Immediate upgrades

- [x] 2.1 Implement integer round-half-up proration and the upgrade branch of `changePlan` (same interval, higher price, immediate, removes pending); verify tests for the 16-of-31-day example (5161 cents), a first-day change (full difference) and a half-cent round-up pass
- [x] 2.2 Verify the upgrade leaves periodStart and periodEnd unchanged and does not mutate the input subscription; covered by tests in `tests/change-plan.test.ts`

## 3. Scheduled changes

- [x] 3.1 Implement downgrades, equal-price moves and monthly/annual switches as scheduled changes (`pendingPlanId` set, charge 0, effective `renewal`, replacing any pending change); verify tests pass
- [x] 3.2 Implement same-plan handling, including cancelling a pending change when the current plan is requested; verify tests for `same_plan` and the cancel case (no `pendingPlanId`, effective `now`) pass

## 4. Refusals and trials

- [x] 4.1 Implement `unknown_plan`, `not_allowed` (cancelled and past_due), `too_many_seats` for immediate, scheduled and trial changes, checked in the ticket order; verify tests for each reason and for the order pass
- [x] 4.2 Implement trial changes as immediate and free with trial end and periods unchanged and no `pendingPlanId`; verify trial downgrade and trial switch to annual tests pass

## 5. Renewal

- [x] 5.1 Extend `renew` to apply `pendingPlanId` (plan, period length from the pending interval, charge from the pending price, no `pendingPlanId` after); verify tests for renewal onto a cheaper plan, across an interval switch and without a pending change pass

## 6. Integration check

- [x] 6.1 Run `npm test` and `npm run typecheck` and confirm both pass with the existing subscription tests unchanged

## Workflow follow-up

- Archive the change after implementation is complete and both checks pass.
