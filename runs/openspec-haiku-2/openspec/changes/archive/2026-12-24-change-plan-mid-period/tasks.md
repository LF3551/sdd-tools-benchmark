# Tasks

## 1. Types and renewal

- [x] 1.1 Add optional `pendingPlanId?: string` to `Subscription` and the `ChangeResult` type to `src/subscriptions.ts`; verify `npm run typecheck` passes
- [x] 1.2 Extend `renew` so a pending change sets the plan, the period length from the pending plan's interval, the charge from its price × seats, and removes `pendingPlanId`; verify tests in `tests/subscriptions.test.ts` cover the downgrade and the monthly-to-annual renewal and pass
- [x] 1.3 Verify that `renew` without `pendingPlanId` keeps the existing tests passing unchanged

## 2. Refusals and same plan

- [x] 2.1 Implement `changePlan` skeleton with the refusal order `unknown_plan`, `not_allowed`, `same_plan`, `too_many_seats`; verify tests cover each reason and the order when several apply
- [x] 2.2 Implement the cancel path: asking for the current plan while a change is pending succeeds with charge 0, `effective: 'now'` and no `pendingPlanId`; verify a test covers it and that asking for the pending plan returns `same_plan`
- [x] 2.3 Implement the seat limit check for all change kinds; verify tests cover a refused downgrade and a refused trial change with too many seats

## 3. Immediate upgrades

- [x] 3.1 Implement the upgrade branch: same interval and higher price per seat, applied now, period dates unchanged, pending change removed; verify tests cover the new plan, the unchanged dates, and the removed `pendingPlanId`
- [x] 3.2 Implement proration with integer round-half-up and the clamp of unused days to the period; verify tests cover a first-day change (full difference), a mid-period change (1548 cents example), a half-cent case rounded up, and an out-of-period `today` clamped
- [x] 3.3 Verify that the input subscription object is not modified after `changePlan`; verify with a test that compares a deep copy before and after

## 4. Scheduled changes

- [x] 4.1 Implement the scheduled branch for same-interval downgrades and equal prices: keep `planId`, set `pendingPlanId`, charge 0, `effective: 'renewal'`; verify tests cover a cheaper plan and an equal price per seat
- [x] 4.2 Implement interval switches as scheduled in both directions, including a higher-priced annual plan; verify tests cover monthly to annual and annual to monthly
- [x] 4.3 Implement replacement of an existing pending change by a new scheduled change; verify a test shows the new `pendingPlanId` replaces the old one

## 5. Trials

- [x] 5.1 Implement the trial branch: every change applies now with charge 0, any direction and interval, trial end and period dates unchanged, no `pendingPlanId`; verify tests cover a trial monthly-to-annual switch and a trial downgrade
- [x] 5.2 Verify that trial checks still apply the refusal order and seat limit; verify a test covers a trial `same_plan` refusal

## 6. Integration check

- [x] 6.1 Run `npm test` and `npm run typecheck` on the whole project; verify both pass with no failing or skipped tests
