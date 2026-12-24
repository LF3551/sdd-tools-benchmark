# Implementation Plan: Mid-Period Plan Change

**Branch**: `001-mid-period-plan-change` | **Date**: 2026-12-24 | **Spec**: [spec.md](./spec.md)

**Note**: This template is filled in by the `/speckit-plan` command; its definition describes the execution workflow.

## Summary

Add `changePlan` to the subscription module. Upgrades apply at once and return a prorated charge;
all other changes are stored on the subscription and applied by `renew`. The work is pure functions
in the existing file, with no new dependencies ([research.md](./research.md)).

## Technical Context

**Language/Version**: TypeScript 7.1.2, strict mode, ES2022

**Primary Dependencies**: none at runtime

**Storage**: N/A (the caller persists the returned subscription)

**Testing**: Vitest 5.1.2; `npm test`, `npm run typecheck`

**Target Platform**: Node.js library

**Project Type**: library

**Performance Goals**: N/A (constant work per call over a small plan list)

**Constraints**: integer cents, UTC ISO dates, no clock access, no argument mutation

**Scale/Scope**: one source file, one test file, one new exported function

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Gate | Before research | After design |
|-----------|------|-----------------|--------------|
| I. Code Quality | strict types, doc comments, no mutation, named errors | PASS | PASS |
| II. Testing Is Required | tests first, every rejection and boundary, exact cents | PASS | PASS |
| III. Maintainability | one place per rule, compatible signatures | PASS | PASS (plan lookup factored into `requirePlan`) |
| IV. Money and Date Correctness | integer cents, single rounding, no negative charge | PASS | PASS |
| V. Simplicity and Compatibility | no new dependency, nothing unrequested | PASS | PASS |

## Project Structure

### Documentation (this feature)

```text
specs/001-mid-period-plan-change/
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
└── subscriptions.ts
tests/
└── subscriptions.test.ts
```

**Structure Decision**: keep the single-module layout; extend the two existing files.

## Complexity Tracking

No constitution violations.
