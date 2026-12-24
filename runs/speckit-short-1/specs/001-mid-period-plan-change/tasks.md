---

description: "Task list for mid-period plan change"
---

# Tasks: Mid-Period Plan Change

**Input**: Design documents from `/specs/001-mid-period-plan-change/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: Requested by the ticket; written first and seen failing.

**Organization**: Grouped by user story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: US1, US2, US3 from spec.md

## Phase 1: Setup (Shared Infrastructure)

- [X] T001 Run `npm test` and `npm run typecheck` on the untouched project to record the baseline for `tests/subscriptions.test.ts`

---

## Phase 2: Foundational (Blocking Prerequisites)

- [X] T002 Add `Subscription.pendingPlanId` (data-model.md `Subscription.pendingPlanId`) with a doc comment in `src/subscriptions.ts`
- [X] T003 Add the `changePlan` signature with date and request validation per data-model.md "Validation" and contracts/subscriptions-api.md in `src/subscriptions.ts`

---

## Phase 3: User Story 1 - Upgrade right away (Priority: P1) MVP

**Goal**: dearer plan at once, prorated charge.

**Independent Test**: exact charge and plan after a mid-period upgrade.

- [X] T004 [US1] Write tests for acceptance scenarios 1-4, the second-upgrade and equal-price edge cases, and each rejection case in `tests/change-plan.test.ts`
- [X] T005 [US1] Implement yearly-cost comparison, current period length and prorated charge (FR-002 to FR-004, FR-008) in `src/subscriptions.ts`

**Checkpoint**: upgrades work on their own.

---

## Phase 4: User Story 2 - Downgrade at renewal (Priority: P2)

**Goal**: cheaper plan waits, no refund.

**Independent Test**: change, then renew.

- [X] T006 [US2] Write tests for scenarios 1-3, renewal seat rejection and input immutability in `tests/change-plan.test.ts`
- [X] T007 [US2] Store the waiting plan in `changePlan` and apply it in `renew` (data-model.md `Subscription.pendingPlanId`) in `src/subscriptions.ts`

---

## Phase 5: User Story 3 - Change one's mind (Priority: P3)

**Goal**: replace or remove the waiting change.

**Independent Test**: second request after a downgrade.

- [X] T008 [US3] Write tests for scenarios 1-3 in `tests/change-plan.test.ts`
- [X] T009 [US3] Handle the current-plan request and clear the waiting plan on upgrade in `src/subscriptions.ts`

---

## Phase 6: Polish & Cross-Cutting Concerns

- [X] T010 Run quickstart.md validation (`npm test`, `npm run typecheck`)
- [X] T011 Record assumptions and the month-end overflow finding in `RUNLOG.md`

---

## Dependencies & Execution Order

- Phase 1, then 2, then US1, US2, US3, then Polish.
- US2 and US3 share `changePlan` with US1, so they run in order.
- Within a story, tests come before implementation.

## Parallel Opportunities

None: all stories edit the same two files.

## Implementation Strategy

MVP is Phases 1-3; then add US2 and US3 and validate after each.
