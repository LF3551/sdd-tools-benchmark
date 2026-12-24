# RUNLOG: BILL-214 change plan mid-period

## Flow
- openspec-propose: change `change-plan-mid-period` created with proposal, specs, design, tasks. `validate --strict` passed.
- openspec-apply-change: 9/9 tasks done. `npm test` and `npm run typecheck` pass.
- openspec-archive-change: new main spec `openspec/specs/subscription-plan-change/spec.md` created from ADDED requirements, change moved to `openspec/changes/archive/2026-12-24-change-plan-mid-period`. `validate --specs` passes.

## Assumptions
- Capability name is `subscription-plan-change`. No existing specs were present, so it is a new capability.
- Proration: unused days = days from `today` to `periodEnd` (today included). Period days = days from `periodStart` to `periodEnd`. Charge is computed with integer arithmetic as floor((2n + d) / 2d), which is round half up.
- A same-interval move with an equal price per seat is scheduled, not an upgrade (the ticket says "lower or equal" for downgrades).
- Check order: unknown plan, then status, then same plan (including the cancel-pending case), then seat limit. The cancel-pending path does not reach the seat check.
- Trial changes are checked against the seat limit before being applied (ticket: `too_many_seats` applies to trials).
- If the current plan id is missing from the plan list, `changePlan` throws, the same as `renew` and `periodCharge` do.
- `today` is not validated against the period. The caller is trusted, as the ticket states.
- `renew` does not re-check seats against the pending plan (seats cannot change in this module).
- `renew` behaviour for `past_due` is unchanged (it still renews), since the ticket does not mention it.
- Tests for the new behaviour are in a new file `tests/change-plan.test.ts`. The existing `tests/subscriptions.test.ts` is unchanged.
- The proposal skill says to stop after the artifacts. The run continued to apply and archive, as the task requires.
- No artifact rules were configured, so the sync used the delta text as it was, with `# Spec Delta` changed to the main spec title and `## ADDED Requirements` changed to `## Requirements`.
- Archive folder date prefix is 2026-12-24, the current date in this environment.
