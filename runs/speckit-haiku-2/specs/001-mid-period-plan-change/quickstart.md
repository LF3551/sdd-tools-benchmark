# Quickstart: Mid-Period Plan Change

## Prerequisites

- Node.js with the project's existing dependencies installed (`npm install` already done).

## Validate

```sh
npm test
npm run typecheck
```

Expected: all Vitest tests pass (existing tests plus the new `changePlan` and renewal-with-pending cases),
and the TypeScript check reports no errors.

## Manual spot check (optional)

With the project's existing plan catalogue `PLANS`, a `team-month` subscription with 4 seats on day one of
March (`periodStart` `2026-03-01`, `periodEnd` `2026-04-01`) moving to `business-month` should charge
(4900 − 2400) × 4 × 31 ÷ 31 = 10000 cents.

See `contracts/change-plan.md` for the function contract and `data-model.md` for the field rules.
