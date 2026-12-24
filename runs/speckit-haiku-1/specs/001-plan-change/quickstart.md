# Quickstart: Mid-Period Plan Change

## Prerequisites

- Node.js with the project's existing dependencies installed (`node_modules` is already linked).
- No new tools or services.

## Validate the feature

From the repository root:

```sh
npm test
npm run typecheck
```

Expected outcome: all tests pass, including `tests/plan-change.test.ts`, and the type check reports no errors.

## Spot check by hand

Starter monthly, 3 seats, period 2026-03-01 to 2026-04-01, request Team monthly on 2026-03-16:
the result is `ok: true`, `effective: 'now'`, `chargeCents: 2323`, and the period dates are unchanged.

Team monthly, 4 seats, request Starter monthly: the result is `ok: true`, `effective: 'renewal'`,
`chargeCents: 0`, and `subscription.pendingPlanId` is `'starter-month'`.

See `contracts/subscriptions-api.md` for the function signature and `data-model.md` for the full state table.
