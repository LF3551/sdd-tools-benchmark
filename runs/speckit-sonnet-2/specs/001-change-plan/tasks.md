---

description: "Task list for changing plan in the middle of a billing period"
---

# Tasks: Change Plan in the Middle of a Billing Period

**Input**: Design documents from `/specs/001-change-plan/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: Requested by the ticket and required by the constitution; written first, seen failing.

**Organization**: Grouped by user story, P1 stories first.

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [X] T001 Run `npm test` and `npm run typecheck` to record the baseline (package.json)

## Phase 2: Foundational (blocks all stories)

- [X] T002 Add optional `pendingPlanId` to `Subscription` per data-model.md `Subscription.pendingPlanId`, and the `ChangeResult` type per contracts/subscriptions.md, in src/subscriptions.ts
- [X] T003 Extract a `requirePlan` helper and use it in `periodCharge` and `renew` in src/subscriptions.ts
- [X] T004 Create fixtures (subscription builder, success/refusal helpers) in tests/change-plan.test.ts

**Checkpoint**: existing tests still pass.

## Phase 3: User Story 1 - Upgrade immediately (P1) MVP

**Goal**: pro-rated immediate upgrade. **Independent Test**: upgrade on a known day, check charge.

- [X] T005 [US1] Write failing tests (mid-period, first day, last day, half-cent rounding, no input mutation) in tests/change-plan.test.ts
- [X] T006 [US1] Implement `changePlan` upgrade path and pro-rata charge in src/subscriptions.ts

## Phase 4: User Story 2 - Schedule for renewal (P1)

**Goal**: downgrades and interval switches wait; renewal applies them. **Independent Test**: schedule, then renew.

- [X] T007 [US2] Write failing tests (downgrade, equal price, both interval directions, replacement, upgrade clears pending, renewal both intervals) in tests/change-plan.test.ts
- [X] T008 [US2] Implement scheduling per data-model.md `Subscription.pendingPlanId` and clear it on upgrade in src/subscriptions.ts
- [X] T009 [US2] Apply the pending plan in `renew` in src/subscriptions.ts

## Phase 5: User Story 5 - Refusals (P1)

**Goal**: one reason per refusal, fixed order. **Independent Test**: each alone and combined.

- [X] T010 [US5] Write failing tests (all four reasons, seat limit exactly and above, order, scheduled and trial seat refusal) in tests/change-plan.test.ts
- [X] T011 [US5] Implement guard clauses per data-model.md `ChangeResult.reason`, `Subscription.status`, `Subscription.seats` in src/subscriptions.ts

## Phase 6: User Story 3 - Cancel a pending change (P2)

**Goal**: asking for the current plan drops the pending one. **Independent Test**: schedule, cancel.

- [X] T012 [US3] Write failing tests (cancel, cancel with too many seats) in tests/change-plan.test.ts
- [X] T013 [US3] Implement cancellation in src/subscriptions.ts

## Phase 7: User Story 4 - Trials (P2)

**Goal**: free immediate switch. **Independent Test**: change a trialing subscription.

- [X] T014 [US4] Write failing tests (up, down, interval, dates unchanged, renewal after trial) in tests/change-plan.test.ts
- [X] T015 [US4] Implement the trial path in src/subscriptions.ts

## Phase 8: Polish

- [X] T016 Record assumptions in RUNLOG.md
- [X] T017 Run quickstart.md validation (`npm test`, `npm run typecheck`)

## Dependencies & Execution Order

Setup, then Foundational, then US1, US2, US5, US3, US4, Polish. US2 onwards builds on the
function created in US1. All story tasks share two files, so none runs in parallel.

## Parallel Example

No parallel tasks: every story edits `src/subscriptions.ts` and `tests/change-plan.test.ts`.

## Implementation Strategy

MVP is US1. Each later phase adds one behaviour and ends with a green test run.
US1 alone is not safe to ship without the US5 refusals.
