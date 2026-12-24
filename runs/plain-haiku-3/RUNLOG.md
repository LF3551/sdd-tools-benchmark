# BILL-214 run log

## Result
- `npm test`: 33 tests pass (2 files, the 10 existing tests plus 23 new in `tests/change-plan.test.ts`).
- `npm run typecheck`: passes.

## Assumptions
- Upgrade = same interval and a higher price per seat. Everything else (downgrade, equal price, interval switch) is scheduled.
- Unused days = `daysBetween(today, periodEnd)`, so a change on the first day costs the full difference. Period length = `daysBetween(periodStart, periodEnd)`.
- Rounding is done in integer arithmetic: `floor((2n + d) / 2d)`, which is round half up with no float error.
- Check order: unknown_plan, not_allowed, same_plan (current plan with nothing pending, or the pending plan), too_many_seats.
- Asking for the current plan while a change is pending cancels it. The seat check is not applied to that cancel path.
- Trial changes apply immediately at zero charge; `trialEnd` and period dates are kept.
- A pending plan that is not in `plans` makes `renew` throw `Unknown plan`, the same way an unknown current plan already does.
- If the current plan is not in `plans`, `changePlan` throws (it is an invariant violation, not a refusal).
- Input subscriptions are never mutated; `pendingPlanId` is removed with `delete` on a copy.
- No git commit made; the changes are left in the working tree.
