# Implementation Plan: Mid-Period Plan Change

**Branch**: `001-change-plan` | **Date**: 2026-12-24 | **Spec**: [spec.md](./spec.md)

**Note**: This template is filled in by the `/speckit-plan` command; its definition describes the execution workflow.

## Summary

Add one pure function, `changePlan`, to the existing subscription module, one optional field,
`pendingPlanId`, to `Subscription`, and make `renew` honour that field. Refusals are typed results
checked in the fixed order; the proration reuses the existing `daysBetween`. No new files in
`src/`, no new dependencies (see [research.md](./research.md)).

## Technical Context

**Language/Version**: TypeScript 7.1.2, strict mode, ES2022 modules

**Primary Dependencies**: none at runtime

**Storage**: N/A (callers persist the returned object)

**Testing**: Vitest 5.1.2 (`npm test`), `tsc --noEmit` (`npm run typecheck`)

**Target Platform**: Node.js

**Project Type**: library (domain module)

**Performance Goals**: none specific; constant work plus a linear lookup over a handful of plans

**Constraints**: integer cents, UTC ISO dates, no clock access, inputs never modified

**Scale/Scope**: one module, one new function, one changed function, one new field

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | How the plan complies | Pre-research | Post-design |
|---|---|---|---|
| I. Code Quality | Discriminated-union result, no casts or suppressions; throw only for corrupt data | PASS | PASS |
| II. Tested Behaviour | Tests per user story written before code; boundaries and precedence covered; existing tests untouched | PASS | PASS |
| III. Simplicity | Lives in `src/subscriptions.ts`, reuses `findPlan`, `daysBetween`, `periodCharge`, `nextPeriodStart` | PASS | PASS |
| IV. Exact Money and Dates | Integer cents, single half-up rounding, `today` passed in | PASS | PASS |
| V. Side-Effect Free | Spread into new objects; `Subscription` holds only primitives | PASS | PASS |

No violations.

## Project Structure

### Documentation (this feature)

```text
specs/001-change-plan/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── change-plan.md
├── checklists/
│   └── requirements.md
└── tasks.md             # created by /speckit-tasks
```

### Source Code (repository root)

```text
src/
└── subscriptions.ts        # changePlan, ChangeResult, pendingPlanId, renew

tests/
├── subscriptions.test.ts   # existing, unchanged
└── change-plan.test.ts     # new
```

**Structure Decision**: single project; behaviour belongs to the module that already owns
subscriptions. Tests for the new behaviour go in their own file to keep the existing one untouched.

## Complexity Tracking

No violations to justify.
