# Quickstart: validate the plan change

## Prerequisites

Dependencies are already installed (`node_modules`).

## Run

```bash
npm test
npm run typecheck
```

Both must succeed.

## Scenarios proved by the tests

See the [contract](./contracts/subscriptions-api.md) and [data model](./data-model.md).

1. Team to Business on 2026-03-16 with 4 seats charges 5161 cents, effective now.
2. Business to Team stays on Business with Team pending; `renew` moves to Team.
3. Monthly to annual is pending; `renew` produces a one-year period.
4. Asking for the current plan with a pending change cancels it.
5. A trial changes plan at once for 0.
6. Each refusal reason appears, in the required precedence.
