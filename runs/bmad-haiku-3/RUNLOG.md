# Run log: BILL-214 (change plan mid-period)

## Steps
1. `bmad setup`: first install, status `created`, then `current: true`. Config questions answered with defaults (`design_system = ""`, `repo_topology = "monorepo"`).
2. `bmad-agent-dev` (BUILD, unattended, `workflow.interactive=false`): implemented the ticket. Review level `medium` (default), run as one fresh read-only reviewer.

## Assumptions
- Branch: the repo was on `main`, which BUILD refuses to edit without consent. Work went to local branch `bill-214-change-plan`. Nothing was pushed.
- Cancelling a pending change (requesting the current plan) returns success before the seat check. The current plan is assumed to fit the seats already.
- `renew` on a pending plan does not re-check seats against that plan. The ticket does not require it, and no seat-changing function exists yet.
- Proration: unused days = `daysBetween(today, periodEnd)`; period days = `daysBetween(periodStart, periodEnd)`. Rounding uses integer arithmetic `floor((2n + d) / 2d)`, which is half up for positive values. `today` is trusted to be inside the period (no clamping).
- Trial with the same plan and no pending change returns `same_plan` (the ticket only exempts the cancel-pending case).
- Interval switches on a trial are free and immediate, with period dates unchanged, following the trial rule.
- Pre-existing and out of scope: `nextPeriodStart` uses `setUTCMonth`, so a period starting on the 31st rolls over (2026-01-31 + 1 month = 2026-03-03). Not changed.

## Review
- Fresh reviewer, read-only: no defects in `src/subscriptions.ts` against TICKET.md. Its test-gap notes were judged low value; the seat-limit path for scheduled changes is covered by the downgrade refusal test.
- Mutation check: breaking the rounding made 2 tests fail. The source was restored and 28 tests pass.

## Verification
- `npm test`: 2 files, 28 tests, all pass (exit 0).
- `npm run typecheck`: exit 0.
