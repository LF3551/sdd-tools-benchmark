# Quickstart: validate Mid-Period Plan Change

Prerequisite: `node_modules` present.

```sh
npm test
npm run typecheck
```

Expected: both pass. `tests/change-plan.test.ts` covers the scenarios in [spec.md](./spec.md) and
the rejection cases in [contracts/subscriptions-api.md](./contracts/subscriptions-api.md).
