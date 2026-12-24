# Tasks

## 1. Data model

- [x] 1.1 Add the optional `pendingPlanId?: string` field and the `ChangeResult` type to `src/subscriptions.ts`, and verify `npm run typecheck` passes

## 2. Plan change rules

- [x] 2.1 Implement `changePlan` for refusals in the spec order (`unknown_plan`, `not_allowed`, `same_plan`, `too_many_seats`), including cancelling a pending change, and add tests in `tests/subscriptions.test.ts` for each refusal and for the cancel case
- [x] 2.2 Implement immediate upgrades with proration (integer half-up rounding, unused days include today, period dates unchanged, pending plan removed) and add tests for the first day, mid-period, half-cent and the input not being modified
- [x] 2.3 Implement scheduled downgrades and monthly/annual switches (`pendingPlanId` set, charge 0, `effective: 'renewal'`, replacing an earlier pending plan) and add tests for each case, including a higher-priced annual switch
- [x] 2.4 Implement trial changes (immediate, free, trial end and period unchanged, no pending plan) and add tests for a trial moving to an annual plan and for a trial with too many seats
- [x] 2.5 Implement the status rule (cancelled and past-due give `not_allowed`) and add tests for both statuses

## 3. Renewal

- [x] 3.1 Extend `renew` so a pending plan becomes the plan of the new period, its interval sets the period length, the charge uses the pending plan, and `pendingPlanId` is removed; add tests for a pending annual switch and for renewal without a pending plan

## 4. Integration check

- [x] 4.1 Run `npm test` and `npm run typecheck` and verify both pass with the new tests included

## Workflow follow-up

- Archive the change with `openspec-archive-change` once the tasks above are complete.
