# Implementation Plan: Mid-Period Plan Change

**Branch**: `001-plan-change` | **Date**: 2026-12-24 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/001-plan-change/spec.md` (ticket BILL-214)

**Note**: Stack decision from the owner: keep the existing stack (TypeScript, Vitest, TypeScript compiler). No new dependencies.

## Summary

Add a pure `changePlan` operation to the subscription module that decides between an immediate prorated
upgrade, a free immediate trial change, a scheduled change (downgrade, interval switch, pending replacement)
and a cancellation of a pending change, or refuses the request with one reason. Extend `renew` so that a
pending change becomes the plan of the new period. Everything is integer-cent arithmetic on ISO UTC dates,
with no mutation of inputs.

## Technical Context

**Language/Version**: TypeScript 7.1.2 (target ES2022, ESNext modules, `strict: true`)

**Primary Dependencies**: None added. Existing devDependencies only (`vitest` 5.1.2, `typescript` 7.1.2).

**Storage**: N/A (pure in-memory functions)

**Testing**: Vitest 5.1.2, tests under `tests/**/*.test.ts`, run with `npm test`

**Target Platform**: Node.js library, consumed by other modules of the billing service

**Project Type**: Library module (single project)

**Performance Goals**: N/A (constant-time arithmetic per call)

**Constraints**: Integer cents only; no floating-point money; no mutation of inputs; dates are ISO `YYYY-MM-DD` UTC; no clock reads inside the functions (the date is an argument)

**Scale/Scope**: Five plans in the catalogue today; changes are limited to `src/subscriptions.ts` and new tests

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- I. Code Quality: PASS. Strict TypeScript; new functions are pure and return new subscription objects; money is integer cents; proration uses integer arithmetic with half-up rounding (see research.md).
- II. Testing: PASS. Each rule in the spec maps to a test in `tests/plan-change.test.ts` with exact expected values; `today` is passed in, so tests are deterministic; `npm test` and `npm run typecheck` are the completion gates.
- III. Maintainability: PASS. Shared helpers (`findPlan`, `daysBetween`, `nextPeriodStart`, `periodCharge`) are reused; the new helpers are private to the module; no new dependency is added, which the constitution requires.
- Technology constraints: PASS. Same stack, no `package.json` change.

Result: no violations. Complexity Tracking is not needed.

## Project Structure

### Documentation (this feature)

```text
specs/001-plan-change/
├── plan.md              # This file
├── research.md          # Phase 0 output: proration, rounding and ordering decisions
├── data-model.md        # Phase 1 output: Subscription change and ChangeResult
├── quickstart.md        # Phase 1 output: how to run the validation
├── contracts/
│   └── subscriptions-api.md   # Public function signature and result contract
├── checklists/
│   └── requirements.md
└── spec.md
```

### Source Code (repository root)

```text
src/
└── subscriptions.ts     # MODIFIED: Subscription.pendingPlanId, ChangeResult, changePlan, renew changes

tests/
├── subscriptions.test.ts   # EXISTING: must keep passing unchanged
└── plan-change.test.ts     # NEW: tests for changePlan and pending-aware renew
```

**Structure Decision**: Single project, as in the existing layout. All new logic goes into
`src/subscriptions.ts` because the ticket names that file as the home of `changePlan`. New tests go into a
separate file so the existing suite stays untouched.

## Design Decisions (summary)

1. Proration: `unusedDays = daysBetween(today, periodEnd)` (includes today) and
   `periodDays = daysBetween(periodStart, periodEnd)`. Charge = `diff * seats * unusedDays / periodDays`,
   rounded half-up with integers only.
2. Classification order inside `changePlan`: unknown plan, then status, then same plan (cancel if pending),
   then pending-plan repeat, then seats, then trial, then upgrade/scheduled decision.
3. Upgrade test: same interval AND new price per seat strictly higher than the current plan's price per seat.
   Everything else that is not trial and not the cancel path is scheduled.
4. Renew: applies `pendingPlanId` when present; the pending plan's interval sets the period length.

## Complexity Tracking

Not applicable. No constitution violations.
