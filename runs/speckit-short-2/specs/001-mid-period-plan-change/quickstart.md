# Quickstart: validate Mid-Period Plan Change

## Prerequisites

Dependencies installed (`node_modules` present).

## Run

```bash
npm test
npm run typecheck
```

## Expected outcomes

Both commands exit 0. The `changePlan` tests show, for 4 seats on Team monthly, 1 March to 1 April
(see [contracts](./contracts/subscriptions-api.md)):

1. Business monthly on 17 March: applied at once, 4839 cents.
2. Business annual on 17 March: period 2026-03-17 to 2027-03-17, 191355 cents.
3. Starter with 3 seats: waits, 0 cents; `renew` moves to Starter and charges 2700 cents.
