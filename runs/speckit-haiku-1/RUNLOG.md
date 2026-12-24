# Run log: BILL-214 Mid-Period Plan Change (speckit flow)

## Steps

1. speckit-constitution: wrote `.specify/memory/constitution.md` v1.0.0 (principles: Code Quality, Testing, Maintainability; stack constraints; workflow; governance).
2. speckit-specify: created `specs/001-plan-change/` with `spec.md` (5 user stories, 18 FRs, 4 SCs) and `checklists/requirements.md` (all items pass); wrote `.specify/feature.json`.
3. speckit-plan: `plan.md`, `research.md`, `data-model.md`, `contracts/subscriptions-api.md`, `quickstart.md`. Constitution check passed, no complexity violations.
4. speckit-tasks: `tasks.md` with 21 tasks in 9 phases (setup, foundational, US1-US5, refusals, polish).
5. speckit-implement: `src/subscriptions.ts` (changePlan, ChangeResult, pendingPlanId, pending-aware renew) and `tests/plan-change.test.ts`. All 21 tasks marked [X]. npm test and npm run typecheck pass.
6. speckit-converge (round 1): no gaps found against spec, plan, tasks and constitution. tasks.md left unchanged; result Converged. No second implement round was needed.

## Assumptions

- Constitution ratification date set to 2026-12-24 (no date existed; the run date was used). Last amended is the same date.
- Constitution Sync Impact Report kept as an HTML comment at the top of the file; the skill says it is removed before commit, and nothing is committed here.
- Feature directory is `specs/001-plan-change` (sequential numbering, no earlier specs existed). No git branch was created: no `before_specify` hook exists (no `.specify/extensions.yml`), and the workspace is not a branch-based flow for this run.
- `contracts/` was written although the module is in-process only, because the ticket defines the public function signature.
- A current plan id missing from the catalogue throws an Error (same as `periodCharge` and `renew`); it is not reported as `unknown_plan`, which is reserved for the requested plan.
- "Same billing interval and lower or equal price per seat" is scheduled. A same-price move between plans on the same interval is therefore scheduled, not applied at once.
- Refusal order is unknown_plan, not_allowed, same_plan (includes repeating the pending plan), too_many_seats. The cancel-pending success path is checked before the seat limit because it stays on the current plan.
- Proration uses `daysBetween(today, periodEnd)` for unused days (today included) and `daysBetween(periodStart, periodEnd)` for the period length; rounding is integer half-up.
- `renew` of a cancelled subscription still throws, as before.
- Trial changes ignore price and interval, and clear any pending change.
- Tests for rounding use a custom two-to-three-day plan catalogue to hit exact half-cent cases.
- `.specify/feature.json` is written by the spec step as the skill requires; `.specify/.gitignore` marks it as machine-local, so it is not meant to be committed.
