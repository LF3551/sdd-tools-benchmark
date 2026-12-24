# Implementation Plan: Mid-Period Plan Change

**Branch**: `001-mid-period-plan-change` (informational; no git branch created) | **Date**: 2026-12-24 | **Spec**: [spec.md](./spec.md)

**Note**: Filled by the `/speckit-plan` workflow. Stack fixed by the user: TypeScript and Vitest, no new dependencies.

## Summary

Add `changePlan` to the existing subscription module `src/subscriptions.ts`. It is a pure function that
takes the subscription, the requested plan id, today's ISO date and the plan catalogue, and returns either
a new subscription with the charge and effective timing, or one refusal reason. Upgrades apply now with a
prorated charge; downgrades and interval switches are scheduled through a new optional `pendingPlanId`
field; trials change for free and immediately. `renew` is extended to apply a pending change. Tests are
added in `tests/subscriptions.test.ts` (or a sibling test file), following the existing style.

## Technical Context

**Language/Version**: TypeScript 7.x (existing `typescript` devDependency), ES2022 target, ES modules, strict mode

**Primary Dependencies**: None added. Existing devDependencies only (Vitest 5, TypeScript).

**Storage**: N/A (pure in-memory computation)

**Testing**: Vitest (`npm test` runs `vitest run` over `tests/**/*.test.ts`)

**Target Platform**: Node.js library module

**Project Type**: Library module (internal billing logic)

**Performance Goals**: N/A (constant-time arithmetic per call)

**Constraints**: Integer cents only; no mutation of inputs; dates are ISO `YYYY-MM-DD` UTC strings; no clock reads inside domain functions

**Scale/Scope**: One new exported function, one new optional field, one changed function (`renew`), one new result type, plus tests

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- I. Pure, Explicit Domain Logic: PASS. `changePlan` takes `today` and `plans` as arguments and returns a new object.
- II. Money Is Integer Cents: PASS. Proration uses integer arithmetic: `numerator = delta * seats * unusedDays`, rounded half up with integer division over `periodDays`. No floats for money.
- III. Test-First for Business Rules: PASS (planned). Tasks put a failing test before each rule's implementation.
- IV. Complete Branch Coverage of Changed Logic: PASS (planned). Each refusal, each branch of upgrade/downgrade/trial/cancel/renewal has a test.
- V. Simple, Maintainable Code: PASS. Helpers extracted (price per seat, interval check, unused days, proration); no new dependencies.
- Technical Constraints: PASS. TypeScript strict; `npm run typecheck` must pass; no dependency change.

No violations, so the Complexity Tracking table stays empty.

## Project Structure

### Documentation (this feature)

```text
specs/001-mid-period-plan-change/
├── spec.md
├── plan.md              # this file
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
└── subscriptions.ts     # add ChangeResult, changePlan, pendingPlanId, helpers; extend renew

tests/
└── subscriptions.test.ts  # extend with changePlan and renew-with-pending cases
```

**Structure Decision**: Single existing module and its existing test file. The ticket names
`src/subscriptions.ts` as the location, and the project has no other source layout to follow. Helpers
stay private to the module (not exported) unless a test needs them.

## Complexity Tracking

> Not needed: no Constitution Check violations.
