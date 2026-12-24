# Implementation Plan: Mid-Period Plan Change

**Branch**: `001-mid-period-plan-change` | **Date**: 2026-12-24 | **Spec**: [spec.md](./spec.md)

**Note**: This template is filled in by the `/speckit-plan` command; its definition describes the execution workflow.

## Summary

Add `changePlan` to the subscription module: upgrades apply at once with a prorated charge,
downgrades are stored as `pendingPlanId` and applied by `renew`. Decisions are in
[research.md](./research.md).

## Technical Context

**Language/Version**: TypeScript 7.1.2, strict, ES2022 modules

**Primary Dependencies**: none at runtime (no new dependencies)

**Storage**: N/A (pure functions over in-memory records)

**Testing**: Vitest 5.1.2

**Target Platform**: server-side JavaScript

**Project Type**: library

**Performance Goals**: N/A (constant-time calculations)

**Constraints**: integer cents, ISO UTC dates, inputs not mutated

**Scale/Scope**: one source file, one new test file

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Gate | Before | After design |
|-----------|------|--------|--------------|
| I. Code Quality | strict types, pure functions, explicit errors | Pass | Pass |
| II. Testing | exact cents, a test per rejection | Pass | Pass |
| III. Maintainability | doc comments, one place per rule, reuse helpers | Pass | Pass |
| IV. Money and Date Safety | integer cents, single rounding, no negatives, `today` passed in | Pass | Pass |
| V. Simplicity and Compatibility | no new dependency, additive types | Pass | Pass |

## Project Structure

### Documentation (this feature)

```text
specs/001-mid-period-plan-change/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/subscriptions-api.md
└── tasks.md
```

### Source Code (repository root)

```text
src/
└── subscriptions.ts        # changePlan, pendingPlanId, renew update

tests/
├── subscriptions.test.ts   # existing, unchanged
└── change-plan.test.ts     # new
```

**Structure Decision**: single existing module; new tests in their own file.

## Complexity Tracking

No violations.
