# Run log: BILL-214 Mid-Period Plan Change (speckit flow)

## Steps

1. speckit-constitution: wrote `.specify/memory/constitution.md` v1.0.0 (principles: Code Quality, Testing, Maintainability, Simplicity and Explicit Behaviour).
2. speckit-specify: `specs/001-change-plan/spec.md` and `checklists/requirements.md` (all items pass, no NEEDS CLARIFICATION markers). `.specify/feature.json` points to the feature directory.
3. speckit-plan: `plan.md`, `research.md`, `data-model.md`, `contracts/change-plan.md`, `quickstart.md`. No new dependencies. Constitution check passed.
4. speckit-tasks: `tasks.md` with 19 tasks in 7 phases, organized by user story (US1 to US4).
5. speckit-implement: tests written first (red: 27 failing with `changePlan is not a function`), then implementation (green). Tasks T001 to T018 marked `[X]`. T019 is this log.
6. speckit-converge (round 1): no gaps found against spec, plan, tasks, or constitution, so `tasks.md` was left unchanged (no Convergence phase). One constitution wording issue was fixed before the check: Principle IV said all edge-case outcomes must be typed results, which conflicts with the pre-existing throw in `renew` on cancelled subscriptions. The principle now covers refusals of change requests only.
7. Result: Converged on round 1, so no second implement pass was needed.

## Assumptions

- **Upgrade vs schedule**: an upgrade is a move to a plan on the same interval with a strictly higher `priceCents`. An equal price is scheduled, not applied immediately.
- **Unused days**: `unusedDays = daysBetween(today, periodEnd)` (includes today); `daysInPeriod = daysBetween(periodStart, periodEnd)`. Rounding uses integer arithmetic, half up.
- **Cancel-pending branch**: the seat check is applied to it too (against the current plan). Real data should always satisfy it, so this has no visible effect.
- **`today`** is not validated against the period. Values outside the period produce the formula result as is.
- **Current plan missing from the plan list** during an immediate upgrade throws `Unknown plan`, matching `periodCharge`. This is treated as invalid stored data.
- **`renew` with a pending plan** does not run seat checks, because the ticket does not ask for them.
- **Payments, refunds, invoicing** are out of scope; `changePlan` only returns the amount.
- **Constitution date**: no prior ratification date existed, so `2026-12-24` is used for both ratification and last amendment.
- **Spec directory**: `specs/001-change-plan` (sequential numbering from `init-options.json`). No branch was created; changes stay in the working tree and are not committed.
- **Tests**: the tasks skill makes tests optional, but the ticket requires them, so test tasks were included. `tests/subscriptions.test.ts` is unchanged.

## Final checks

- `npm test`: passes, 2 files, 37 tests (5 existing, 32 new).
- `npm run typecheck`: passes (exit 0).
