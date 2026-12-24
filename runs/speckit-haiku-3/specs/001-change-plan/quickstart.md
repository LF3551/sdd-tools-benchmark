# Quickstart: Mid-Period Plan Change (BILL-214)

Prerequisites: Node.js and the project's installed dev dependencies.

1. Run the checks:
   ```sh
   npm test
   npm run typecheck
   ```
2. Expected: all tests in `tests/subscriptions.test.ts` and `tests/change-plan.test.ts` pass;
   typecheck reports no errors.
3. Spot check by hand in a Node REPL is not required; the test file covers the worked example:
   a monthly Starter subscription with 3 seats, period 2026-03-01 to 2026-04-01, changed to monthly Team
   on 2026-03-16 costs 2323 cents (4500 x 16 / 31 = 2322.58, rounded half up).

See `contracts/change-plan.md` for the function contract and `data-model.md` for the field and state rules.
