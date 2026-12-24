---

description: "Task list for mid-period plan change"
---

# Tasks: Mid-Period Plan Change

**Input**: Design documents from `specs/001-change-plan/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: Requested by the ticket and required by the constitution.

**Organization**: Tasks are grouped by user story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to

## Phase 1: Setup (Shared Infrastructure)

- [X] T001 Confirm the baseline: `npm test` and `npm run typecheck` pass with `package.json` unchanged

---

## Phase 2: Foundational (Blocking Prerequisites)

- [X] T002 Add `pendingPlanId` (data-model.md `Subscription.pendingPlanId`) and the `ChangeResult` type (data-model.md `ChangeResult.reason`, `ChangeResult.effective`, `ChangeResult.chargeCents`) in src/subscriptions.ts
- [X] T003 Create test fixtures in tests/change-plan.test.ts
- [X] T004 Write tests for refusals and their order (data-model.md "Validation order") in tests/change-plan.test.ts
- [X] T005 Implement `changePlan` refusal checks in src/subscriptions.ts

**Checkpoint**: refusals work

---

## Phase 3: User Story 1 - Upgrade immediately (Priority: P1) MVP

**Goal**: immediate, pro-rated upgrade.

**Independent Test**: upgrade and check plan, charge and period.

- [X] T006 [US1] Write failing tests for upgrade charge, first and last day, half-cent rounding, pending removal and input immutability in tests/change-plan.test.ts
- [X] T007 [US1] Implement immediate pro-rated upgrade (data-model.md `ChangeResult.chargeCents`) in src/subscriptions.ts

---

## Phase 4: User Story 2 - Schedule downgrade or interval switch (Priority: P2)

**Goal**: scheduled changes that renewal applies.

**Independent Test**: schedule, then renew.

- [X] T008 [US2] Write failing tests for downgrade, equal price, both interval directions, replacement and renewal in tests/change-plan.test.ts
- [X] T009 [US2] Implement scheduling (data-model.md `Subscription.pendingPlanId`, `ChangeResult.effective`) in src/subscriptions.ts
- [X] T010 [US2] Make `renew` apply the pending plan (data-model.md `Subscription.pendingPlanId`) in src/subscriptions.ts

---

## Phase 5: User Story 3 - Cancel a pending change (Priority: P3)

**Goal**: asking for the current plan drops the pending change.

**Independent Test**: request the current plan with a change pending.

- [X] T011 [US3] Write failing tests for cancel and pending same plan in tests/change-plan.test.ts
- [X] T012 [US3] Implement cancellation in src/subscriptions.ts

---

## Phase 6: User Story 4 - Trial changes (Priority: P4)

**Goal**: free immediate changes while trialing.

**Independent Test**: change a trial up, down and across intervals.

- [X] T013 [US4] Write failing tests for trial changes and trial seat limit in tests/change-plan.test.ts
- [X] T014 [US4] Implement the trial branch in src/subscriptions.ts

---

## Phase 7: Polish & Cross-Cutting Concerns

- [X] T015 Run quickstart.md validation (`npm test`, `npm run typecheck`) and record assumptions in RUNLOG.md

---

## Dependencies & Execution Order

- Phase 1, then Phase 2, then stories in priority order, then polish.
- US1 and US2 depend only on Phase 2. US3 depends on US2 (a pending change exists through it).
  US4 depends only on Phase 2.

## Parallel Opportunities

None: all work shares `src/subscriptions.ts` and `tests/change-plan.test.ts`, so tasks run in order.

## Parallel Example: User Story 1

Not applicable; T006 precedes T007.

## Implementation Strategy

MVP is Phase 1 to Phase 3. Then add US2, US3 and US4, running the tests after each.

## Phase 8: Convergence

- [X] T016 Add a test in tests/change-plan.test.ts that cancelling a pending change is refused with `too_many_seats` when seats exceed the current plan's limit per FR-011 / Constitution II (partial)
