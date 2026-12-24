# Quickstart: validating Mid-Period Plan Change

## Prerequisites

Dependencies installed (`node_modules` present).

## Commands

```bash
npm test
npm run typecheck
```

Expected: all test files pass (existing `tests/subscriptions.test.ts` unchanged, new
`tests/change-plan.test.ts`), and the type check prints no errors.

## Scenarios proven by the tests

With `PLANS`, 4 seats, period 2026-03-01 to 2026-04-01 (see [contract](./contracts/change-plan.md)):

1. `team-month` to `business-month` on 2026-03-16: now, charge 5161.
2. `business-month` to `team-month`: scheduled, charge 0; `renew` then charges 9600.
3. `team-month` to `business-year`: scheduled; `renew` gives a one-year period, charge 196000.
4. Back to the current plan while pending: pending removed, charge 0.
5. Trialing, any direction: now, charge 0.
6. `starter-month` with 4 seats: `too_many_seats`.
