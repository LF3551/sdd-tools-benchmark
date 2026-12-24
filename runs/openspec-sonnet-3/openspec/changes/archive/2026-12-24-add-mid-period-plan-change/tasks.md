# Tasks

## 1. Plan change

- [x] 1.1 Add `pendingPlanId`, `ChangeResult` and `changePlan` refusals to `src/subscriptions.ts`, verified by tests in `tests/change-plan.test.ts` for each reason, their order and the seat limit
- [x] 1.2 Implement immediate prorated upgrades and trial changes, verified by tests for mid-period, first day, half-cent rounding, trial and untouched input
- [x] 1.3 Implement scheduled changes, replacing and cancelling a pending change, verified by tests for each case

## 2. Renewal

- [x] 2.1 Make `renew` apply a pending change, verified by tests for monthly to annual, annual to monthly and downgrade

## 3. Integration

- [x] 3.1 Run `npm test` and `npm run typecheck` and confirm both pass
