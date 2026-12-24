# Quickstart: validate Change Plan

Prerequisites: installed `node_modules`.

```bash
npm test
npm run typecheck
```

Expected: all test files pass and the type check reports nothing.

Scenarios to see in `tests/change-plan.test.ts` (rules in [spec.md](./spec.md), shapes in
[contracts/subscriptions.md](./contracts/subscriptions.md)):

1. Team to Business on 2026-03-16, 4 seats: charge 5161, effective now.
2. Business to Team, then renew: charge 0 first, Team price at renewal.
3. Monthly to annual, then renew: one-year period.
4. Pending change cancelled by requesting the current plan.
5. Trial switches freely; refusals come in the documented order.
