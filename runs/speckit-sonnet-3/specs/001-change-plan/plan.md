# Implementation Plan: Mid-Period Plan Change

**Branch**: `001-change-plan` | **Date**: 2026-12-24 | **Spec**: [spec.md](./spec.md)

**Note**: This template is filled in by the `/speckit-plan` command; its definition describes the execution workflow.

## Summary

Add a pure `changePlan` function and a `ChangeResult` type to the subscription module, add the
optional `pendingPlanId` field, and make `renew` apply a pending plan. The function checks
refusals in the required order, then picks one of four outcomes: cancel pending, trial change,
immediate pro-rated upgrade, or scheduled change. Pro-rating uses integer arithmetic.

## Technical Context

**Language/Version**: TypeScript 7.1.2, strict mode, ES modules

**Primary Dependencies**: none at runtime; no new dependencies

**Storage**: N/A

**Testing**: Vitest 5.1.2

**Target Platform**: Node.js library code

**Project Type**: library

**Performance Goals**: N/A (constant work over a handful of plans)

**Constraints**: integer cents; UTC ISO dates; input objects never modified

**Scale/Scope**: one source file, one test directory

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Gate | Before Phase 0 | After Phase 1 |
|-----------|------|----------------|---------------|
| I. Code Quality | strict types, integer cents, no mutation, typed refusals | PASS | PASS |
| II. Testing | a test per rule, exact cents, precedence | PASS | PASS |
| III. Maintainability | simplest design, reuse helpers, no new dependencies | PASS | PASS |

## Project Structure

### Documentation (this feature)

```text
specs/001-change-plan/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── subscriptions-api.md
└── tasks.md
```

### Source Code (repository root)

```text
src/
└── subscriptions.ts        # changePlan, ChangeResult, pendingPlanId, renew

tests/
├── subscriptions.test.ts   # existing, unchanged
└── change-plan.test.ts     # new
```

**Structure Decision**: keep the single module; reuse `findPlan`, `daysBetween`,
`nextPeriodStart` and `periodCharge`.

## Complexity Tracking

No violations.
