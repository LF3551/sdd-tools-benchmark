# Tasks: Mid-Period Plan Change

**Input**: Design documents from `/specs/001-plan-change/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/, quickstart.md

**Tests**: Included. The ticket requires the new behaviour to be covered by tests in `tests/`.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1 to US5)
- Include exact file paths in descriptions

## Path Conventions

- Single project: `src/` and `tests/` at repository root. All behaviour changes are in `src/subscriptions.ts`.

---

## Phase 1: Setup

- [X] T001 Confirm the baseline passes: run `npm test` and `npm run typecheck` from the repository root with no changes (`package.json`)

---

## Phase 2: Foundational (blocking prerequisites)

**Purpose**: Types and shared helpers that every user story depends on.

- [X] T002 Add optional `pendingPlanId?: string` to the `Subscription` interface in `src/subscriptions.ts` (data-model.md, Subscription (extended))
- [X] T003 Add and export the `ChangeResult` union type in `src/subscriptions.ts` (data-model.md, ChangeResult)
- [X] T004 Add private helper `prorateCharge(diffCentsPerSeat, seats, unusedDays, periodDays)` returning integer half-up cents in `src/subscriptions.ts` (research.md, Rounding to the nearest cent)
- [X] T005 Add exported `changePlan(sub, newPlanId, today, plans)` skeleton with refusal checks in order unknown_plan, not_allowed, same_plan, pending-plan repeat, too_many_seats in `src/subscriptions.ts` (contracts/subscriptions-api.md, research.md Check order)

**Checkpoint**: Types compile and the refusal path works; user stories can start.

---

## Phase 3: User Story 1 - Upgrade immediately with a prorated charge (Priority: P1) MVP

**Goal**: Same-interval higher-price moves apply now with a prorated charge.

**Independent Test**: Starter monthly, 3 seats, 2026-03-16 to Team monthly gives charge 2323 and `effective: 'now'`.

### Tests for User Story 1

- [X] T006 [P] [US1] Write tests for the prorated upgrade charge (mid-period, first day, cent rounding) in `tests/plan-change.test.ts` (spec US1 scenarios 1 and 2)
- [X] T007 [P] [US1] Write test that an immediate upgrade removes an existing pending change in `tests/plan-change.test.ts` (spec US1 scenario 3)

### Implementation for User Story 1

- [X] T008 [US1] Implement the immediate upgrade branch (same interval, higher price per seat) in `changePlan` in `src/subscriptions.ts`: new planId, pending removed, charge from `prorateCharge`, period dates unchanged

**Checkpoint**: User Story 1 works on its own.

---

## Phase 4: User Story 2 - Downgrade at the next renewal (Priority: P2)

**Goal**: Equal or lower price on the same interval is scheduled, never refunded.

**Independent Test**: Team monthly, 4 seats to Starter monthly gives pending `starter-month`, charge 0, `effective: 'renewal'`.

### Tests for User Story 2

- [X] T009 [P] [US2] Write tests for scheduled downgrade, pending replacement, pending repeat as same_plan, and cancel-pending success in `tests/plan-change.test.ts` (spec US2 scenarios 1 to 5)

### Implementation for User Story 2

- [X] T010 [US2] Implement the scheduled branch (set `pendingPlanId`, charge 0, `effective: 'renewal'`) and the cancel-pending success path (remove `pendingPlanId`, charge 0, `effective: 'now'`) in `changePlan` in `src/subscriptions.ts`

**Checkpoint**: User Stories 1 and 2 both work.

---

## Phase 5: User Story 3 - Switch between monthly and annual billing at renewal (Priority: P2)

**Goal**: Any interval switch is scheduled for renewal at charge 0.

**Independent Test**: Team monthly to Team annual gives pending `team-year`, charge 0.

### Tests for User Story 3

- [X] T011 [P] [US3] Write tests for monthly to annual and annual to monthly switches being scheduled even when the new price is higher, in `tests/plan-change.test.ts` (spec US3 scenarios 1 and 2)

### Implementation for User Story 3

- [X] T012 [US3] Ensure `changePlan` routes any interval difference to the scheduled branch before the price comparison in `src/subscriptions.ts`

---

## Phase 6: User Story 4 - Free, immediate changes during a trial (Priority: P2)

**Goal**: Trialing subscriptions change plan at once for 0 in any direction and interval.

**Independent Test**: Trialing monthly Starter to Business annual gives charge 0, `now`, trialEnd and periods unchanged, no pending.

### Tests for User Story 4

- [X] T013 [P] [US4] Write tests for trial upgrade, trial downgrade, trial interval switch, and that trial dates and pending stay untouched, in `tests/plan-change.test.ts` (spec US4 scenarios 1 and 2)

### Implementation for User Story 4

- [X] T014 [US4] Add the trialing branch (immediate, charge 0, no pending, dates and trialEnd unchanged) in `changePlan` in `src/subscriptions.ts`

---

## Phase 7: User Story 5 - Renewal applies a pending change (Priority: P2)

**Goal**: `renew` starts the new period on the pending plan.

**Independent Test**: Team monthly, 4 seats, pending `team-year` renews to a one-year period with charge 24000 × 4.

### Tests for User Story 5

- [X] T015 [P] [US5] Write tests for renewal onto a pending downgrade, renewal onto a pending annual plan, and unchanged renewal without a pending change, in `tests/plan-change.test.ts` (spec US5 scenarios 1 to 3)

### Implementation for User Story 5

- [X] T016 [US5] Extend `renew` in `src/subscriptions.ts` to apply `pendingPlanId`: pending plan id, its interval for the period length, its price for the charge, and remove `pendingPlanId`

---

## Phase 8: Refusals and edge cases (cross-cutting)

**Purpose**: Refusal reasons and their order, and the no-mutation guarantee.

- [X] T017 [P] Write tests for `unknown_plan`, `not_allowed` (cancelled and past_due), `same_plan` (current plan with nothing pending), and `too_many_seats` (immediate, scheduled and trial) in `tests/plan-change.test.ts` (spec FR-002, FR-010, FR-012)
- [X] T018 [P] Write tests for the refusal order when several apply, and that the input subscription object is not mutated, in `tests/plan-change.test.ts` (spec FR-003, FR-013)
- [X] T019 Verify `changePlan` in `src/subscriptions.ts` never mutates its input and reports the first refusal in the order unknown_plan, not_allowed, same_plan, too_many_seats

---

## Phase 9: Polish & Cross-Cutting Concerns

- [X] T020 Confirm existing tests in `tests/subscriptions.test.ts` are unchanged and still pass
- [X] T021 Run `npm test` and `npm run typecheck` and fix any failure in `src/subscriptions.ts` or `tests/plan-change.test.ts` (quickstart.md)

---

## Dependencies & Execution Order

- Phase 2 blocks all user stories.
- User Stories 1 to 5 depend on Phase 2 only; within `changePlan`, branches are added in order US1, US2, US3, US4, then US5 modifies `renew`.
- Test tasks in each phase are written before their implementation task.
- Phase 8 depends on the stories it covers.

### Parallel Opportunities

- T006 and T007 can be written in parallel with each other.
- T009, T011, T013, T015, T017 and T018 touch the same test file; they are marked [P] for planning but should be merged sequentially into `tests/plan-change.test.ts`.

## Implementation Strategy

- MVP: Phases 1 to 3 (User Story 1 only).
- Then add stories in priority order; each checkpoint is runnable with `npm test`.
