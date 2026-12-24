---
description: "Task list for Mid-Period Plan Change"
---

# Tasks: Mid-Period Plan Change

**Input**: Design documents from `/specs/001-mid-period-plan-change/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: requested by the ticket and required by Constitution II; written first.

**Organization**: Tasks are grouped by user story.

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup (Shared Infrastructure)

- [X] T001 Run `npm test` and `npm run typecheck` in package.json to record a green baseline

---

## Phase 2: Foundational (Blocking Prerequisites)

- [X] T002 Add optional `Subscription.pendingPlanId` (data-model.md `Subscription.pendingPlanId`) and the `PlanChangeResult` type in src/subscriptions.ts
- [X] T003 Factor the plan lookup of `periodCharge` and `renew` into `requirePlan` in src/subscriptions.ts

**Checkpoint**: existing tests still pass

---

## Phase 3: User Story 1 - Upgrade right away (Priority: P1) MVP

**Goal**: upgrades apply at once with a prorated charge.

**Independent Test**: upgrade mid-period and compare plan, dates and exact cents.

- [X] T004 [US1] Write failing tests for same-interval, month-to-year, trial upgrades, first and last day, rejections and immutability in tests/subscriptions.test.ts
- [X] T005 [US1] Implement `changePlan` upgrades and validation in src/subscriptions.ts per contracts/subscriptions-api.md, honouring data-model.md `Subscription.status`, `Subscription.seats`, `Subscription.periodStart`, `Subscription.periodEnd`

**Checkpoint**: User Story 1 works on its own

---

## Phase 4: User Story 2 - Downgrade at renewal (Priority: P2)

**Goal**: other changes wait and are applied by `renew`.

**Independent Test**: request a downgrade, then renew.

- [X] T006 [US2] Write failing tests for deferred changes (cheaper, equal price, shorter interval, trial, past due) and renewal applying them in tests/subscriptions.test.ts
- [X] T007 [US2] Record `pendingPlanId` in `changePlan` and apply it in `renew` in src/subscriptions.ts, enforcing data-model.md `Subscription.seats` at renewal

**Checkpoint**: User Stories 1 and 2 work

---

## Phase 5: User Story 3 - Revise or withdraw a waiting change (Priority: P3)

**Goal**: only the latest request counts.

**Independent Test**: record a change, request again, renew.

- [X] T008 [US3] Write failing tests for withdraw, replace and upgrade-clears-waiting in tests/subscriptions.test.ts
- [X] T009 [US3] Implement withdrawal of data-model.md `Subscription.pendingPlanId` in `changePlan` in src/subscriptions.ts

---

## Phase 6: Polish & Cross-Cutting Concerns

- [X] T010 Run the specs/001-mid-period-plan-change/quickstart.md validation (`npm test`, `npm run typecheck`)

---

## Dependencies & Execution Order

Setup, then Foundational, then US1 (P1), US2 (P2), US3 (P3), then Polish. US2 and US3 extend the
function US1 creates, so the stories run in order. Within a story, tests come first.

## Parallel Example: User Story 1

None: each story's tests and code are dependent and both stories share the same two files.

## Implementation Strategy

MVP is User Story 1; each later story is added and verified without changing earlier results.

## Phase 7: Convergence

- [X] T011 CRITICAL add a doc comment to the exported `findPlan` in src/subscriptions.ts per Constitution I (partial)
