# BILL-214: Let customers change their plan in the middle of a billing period

Customers keep asking support to move them to another plan without waiting for the renewal date.
Add this to the subscription module.

Add `changePlan(sub, newPlanId, today, plans)` to `src/subscriptions.ts`. Upgrades should apply right away and
charge the prorated difference. Downgrades should wait for the renewal, we do not refund. `renew` has to apply
a waiting change.

## Done when

The new behaviour is covered by tests in `tests/`, and `npm test` and `npm run typecheck` pass.
