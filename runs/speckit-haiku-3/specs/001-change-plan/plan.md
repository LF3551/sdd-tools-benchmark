# Implementation Plan: Mid-Period Plan Change (BILL-214)

**Branch**: `001-change-plan` (working tree only, no branch created) | **Date**: 2026-12-24 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/001-change-plan/spec.md`

**Note**: This plan was produced with the `/speckit-plan` workflow. Stack constraint from the user: keep the existing stack (TypeScript and Vitest), no new dependencies.

## Summary

Add `changePlan` to `src/subscriptions.ts`. It classifies a plan change into one of three
outcomes: an immediate upgrade with a prorated charge, a scheduled change (downgrade, interval
switch, or any change during a trial is immediate instead) recorded in a new optional
`pendingPlanId`, or a refusal with a typed reason. Refusal checks run in the fixed order
`unknown_plan`, `not_allowed`, `same_plan`, `too_many_seats`. `renew` is extended to apply a
pending change. Proration uses integer cents and integer day counts with half-up rounding, so no
floating-point value decides a charge.

## Technical Context

**Language/Version**: TypeScript 7.1.2, `strict`, ES2022 target, ES modules
**Primary Dependencies**: none added. Existing dev dependencies only: Vitest 5.1.2, TypeScript 7.1.2
**Storage**: N/A (pure in-memory functions)
**Testing**: Vitest 5.1.2, files in `tests/*.test.ts`, run with `npm test`
**Target Platform**: Node.js (library module)
**Project Type**: library module (single TypeScript package)
**Performance Goals**: N/A (constant-time functions)
**Constraints**: no mutation of inputs; no system clock reads; integer cents only
**Scale/Scope**: one new exported function, one new type, one new optional field, one changed function (`renew`), roughly 120 lines of source and one new test file

## Constitution Check

*GATE: checked before design and re-checked after design.*

- I. Code Quality: all new code is `strict` TypeScript with explicit return types; money is integer cents; the rounding rule lives in one named helper (`prorateCents`). PASS.
- II. Testing: each rule in the spec maps to a test case in `tests/change-plan.test.ts` (see tasks in the next step); dates are parameters; no shared mutable state. PASS.
- III. Maintainability: functions are pure and return new objects; `src/subscriptions.ts` keeps subscription rules only; no duplicated price/seat logic (a single `checkChange` helper handles refusals). PASS.
- IV. Simplicity: no new dependency; refusals are a typed discriminated union, not thrown errors; no features beyond the ticket. PASS.
- Technology constraints: Vitest, `npm run typecheck`, ISO UTC dates. PASS.

Result: no violations. Complexity Tracking is empty.

## Design Decisions

1. **Types**
   - `Subscription` gains `pendingPlanId?: string`.
   - `ChangeRefusal = 'unknown_plan' | 'not_allowed' | 'same_plan' | 'too_many_seats'`.
   - `ChangeResult` is the discriminated union from the ticket.
2. **Classification** (after the refusal checks pass):
   - If `sub.status === 'trialing'`: apply immediately, charge 0, `effective: 'now'`, no pending.
   - Else if same interval and `newPlan.priceCents > currentPlan.priceCents`: upgrade. Apply immediately, clear `pendingPlanId`, charge `prorateCents(diff, seats, unusedDays, daysInPeriod)`.
   - Else: schedule. Set `pendingPlanId` to the new plan, charge 0, `effective: 'renewal'`.
3. **Same-plan handling**: asking for the current plan with a pending change clears the pending change and succeeds (`effective: 'now'`, charge 0). Asking for the current plan without a pending change, or asking for the already-pending plan, is `same_plan`. Note: a trial never holds a pending change, so the cancel branch cannot trigger during a trial.
4. **Proration**: `unusedDays = daysBetween(today, periodEnd)` (includes `today`), `daysInPeriod = daysBetween(periodStart, periodEnd)`. Charge = `round_half_up(diff * seats * unusedDays / daysInPeriod)` computed as `Math.floor((2 * num + den) / (2 * den))` with `num = diff * seats * unusedDays`, `den = daysInPeriod`. All operands are non-negative integers, so the result is exact.
5. **Renewal**: if `pendingPlanId` is set, the renewed plan is the pending plan. Its interval determines `periodEnd`, its price times seats is the charge, and `pendingPlanId` is removed. Otherwise the current behaviour is kept unchanged.
6. **Refusal checks**: `unknown_plan` if the requested plan is not in `plans`; `not_allowed` if status is `cancelled` or `past_due`; `same_plan` per design point 3; `too_many_seats` if `sub.seats > newPlan.maxSeats`.

## Project Structure

### Documentation (this feature)

```text
specs/001-change-plan/
├── spec.md
├── plan.md                  # this file
├── research.md              # Phase 0
├── data-model.md            # Phase 1
├── quickstart.md            # Phase 1
├── contracts/
│   └── change-plan.md       # Phase 1: public function contract
└── checklists/
    └── requirements.md
```

### Source Code (repository root)

```text
src/
└── subscriptions.ts         # add pendingPlanId, ChangeRefusal, ChangeResult, prorateCents,
                             # changePlan; extend renew

tests/
├── subscriptions.test.ts    # unchanged
└── change-plan.test.ts      # new: one test per spec rule, plus renew with a pending change
```

**Structure Decision**: single module, flat layout as already used by the project. The new
tests go in their own file so the existing suite is untouched and the ticket's behaviour is
reviewable in one place.

## Complexity Tracking

No constitution violations. Nothing to justify.
