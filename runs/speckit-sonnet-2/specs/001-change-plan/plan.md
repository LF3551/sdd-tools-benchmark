# Implementation Plan: Change Plan in the Middle of a Billing Period

**Branch**: `001-change-plan` | **Date**: 2026-12-24 | **Spec**: [spec.md](./spec.md)

**Note**: This template is filled in by the `/speckit-plan` command; its definition describes the execution workflow.

## Summary

Add a pure function `changePlan` to the existing subscription module, add the optional field
`Subscription.pendingPlanId`, and make `renew` apply it. Refusals are typed results; the upgrade
charge is pro-rated with integer arithmetic (see [research.md](./research.md)).

## Technical Context

**Language/Version**: TypeScript 7.1.2, ES modules, strict mode

**Primary Dependencies**: none at runtime; no new dependencies

**Storage**: N/A (the module works on in-memory objects)

**Testing**: Vitest 5.1.2 (`npm test`), type check with `npm run typecheck`

**Target Platform**: Node.js service

**Project Type**: library module

**Performance Goals**: N/A (constant work over a short plan list)

**Constraints**: inputs are not modified; money in integer cents; dates are UTC ISO strings

**Scale/Scope**: one source file, one new test file

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Gate | Before research | After design |
|------|-----------------|--------------|
| I. Strict types, integer money, no input mutation, typed refusals | Pass | Pass |
| II. Every rule tested, tests first, boundaries explicit | Pass | Pass |
| III. Reuse helpers, no new dependency, simplest design | Pass | Pass |

## Project Structure

### Documentation (this feature)

```text
specs/001-change-plan/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── subscriptions.md
└── tasks.md
```

### Source Code (repository root)

```text
src/
└── subscriptions.ts          # changePlan, ChangeResult, pendingPlanId, renew

tests/
├── subscriptions.test.ts     # existing, unchanged
└── change-plan.test.ts       # new
```

**Structure Decision**: Keep the single module; the ticket places `changePlan` in
`src/subscriptions.ts`. Existing `findPlan`, `daysBetween`, `periodCharge` and
`nextPeriodStart` are reused.

## Complexity Tracking

No violations.
