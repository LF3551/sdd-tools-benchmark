# Tasks

## 1. Plan changes

- [x] 1.1 Add `pendingPlanId`, `ChangeResult` and `changePlan` refusals (order, seats) to `src/subscriptions.ts`; verify with refusal tests in `tests/plan-change.test.ts`
- [x] 1.2 Implement trial, immediate prorated upgrade, scheduled and cancel-pending paths; verify with tests for each spec scenario, including half-cent rounding and input immutability

## 2. Renewal

- [x] 2.1 Make `renew` apply a pending change; verify with tests for month-to-year and year-to-month renewal

## 3. Integration

- [x] 3.1 Run `npm test` and `npm run typecheck` and verify both pass
