---

description: "Task list for Mid-Period Plan Change"
---

# Tasks: Mid-Period Plan Change

**Input**: Design documents from `/specs/001-change-plan/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: Requested by the ticket and required by Constitution II; written before the code.

**Organization**: Grouped by user story. All stories share `src/subscriptions.ts` and
`tests/change-plan.test.ts`, so tasks run sequentially.

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Confirm the starting point

- [X] T001 Run `npm test` and `npm run typecheck` against `package.json` scripts and confirm the baseline passes
- [X] T002 Verify `.gitignore` covers the Node/TypeScript patterns of the stack

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Types every story depends on

- [X] T003 Add optional `pendingPlanId` (data-model.md `Subscription.pendingPlanId`) and the `ChangeResult` type from contracts/change-plan.md to `src/subscriptions.ts`
- [X] T004 Create `tests/change-plan.test.ts` with a subscription fixture and a helper that asserts success

**Checkpoint**: Type check passes

---

## Phase 3: User Story 1 - Immediate upgrade (Priority: P1) 🎯 MVP

**Goal**: A dearer plan on the same interval applies now with a prorated charge

**Independent Test**: Upgrade on a known day; check plan, charge, unchanged period and input

### Tests for User Story 1

- [X] T005 [US1] Add failing tests to `tests/change-plan.test.ts`: mid, first and last day charges, half-cent round up, annual upgrade, period unchanged, input not modified

### Implementation for User Story 1

- [X] T006 [US1] Implement `changePlan` upgrade path in `src/subscriptions.ts` using `daysBetween`, respecting data-model.md `Subscription.periodStart` and `Subscription.periodEnd` (never modified) and `Subscription.planId`

**Checkpoint**: Upgrades work

---

## Phase 4: User Story 5 - Refusals (Priority: P1)

**Goal**: One reason per refused request, in the fixed order

**Independent Test**: Each refusal alone and combined

### Tests for User Story 5

- [X] T007 [US5] Add failing tests to `tests/change-plan.test.ts`: four reasons, cancelled and past due, seat limit equal and above, precedence pairs

### Implementation for User Story 5

- [X] T008 [US5] Implement the ordered checks in `src/subscriptions.ts` per data-model.md "Decision order", using data-model.md `Subscription.status` and `Subscription.seats`

**Checkpoint**: Upgrades and refusals work

---

## Phase 5: User Story 2 - Scheduled changes and renewal (Priority: P2)

**Goal**: Downgrades and interval switches wait for renewal and then take effect

**Independent Test**: Schedule, then renew

### Tests for User Story 2

- [X] T009 [US2] Add failing tests to `tests/change-plan.test.ts`: lower price, equal price, monthly to annual and back, scheduled change over seat limit, renewal to monthly and annual pending plans, past-due renewal keeps status

### Implementation for User Story 2

- [X] T010 [US2] Add the scheduling path to `changePlan` in `src/subscriptions.ts` (data-model.md `Subscription.pendingPlanId`)
- [X] T011 [US2] Make `renew` apply data-model.md `Subscription.pendingPlanId` and remove it, in `src/subscriptions.ts`

**Checkpoint**: Scheduled changes take effect at renewal

---

## Phase 6: User Story 3 - Replace or cancel a pending change (Priority: P3)

**Goal**: A pending change can be replaced, cancelled or superseded

**Independent Test**: Requests against a subscription with a pending change

### Tests for User Story 3

- [X] T012 [US3] Add failing tests to `tests/change-plan.test.ts`: replace, request pending, cancel with current plan, cancel over seat limit, upgrade removes pending, refusal keeps pending

### Implementation for User Story 3

- [X] T013 [US3] Implement pending-plan `same_plan` and cancellation in `src/subscriptions.ts`, leaving data-model.md `Subscription.pendingPlanId` absent afterwards

**Checkpoint**: Pending changes behave

---

## Phase 7: User Story 4 - Trials (Priority: P4)

**Goal**: Trial changes are immediate and free

**Independent Test**: Every direction on a trialing subscription

### Tests for User Story 4

- [X] T014 [US4] Add failing tests to `tests/change-plan.test.ts`: dearer, cheaper and annual during trial, dates unchanged, same plan and seat limit refusals

### Implementation for User Story 4

- [X] T015 [US4] Add the trial path to `changePlan` in `src/subscriptions.ts`, keeping data-model.md `Subscription.trialEnd` unchanged

**Checkpoint**: All stories work

---

## Phase 8: Polish & Cross-Cutting Concerns

- [X] T016 Review `src/subscriptions.ts` for duplication and clear naming
- [X] T017 Run the validation in `specs/001-change-plan/quickstart.md`

---

## Dependencies & Execution Order

- Setup (1) -> Foundational (2) -> US1 (3) -> US5 (4) -> US2 (5) -> US3 (6) -> US4 (7) -> Polish (8)
- US3 needs US2 (something must be pending in real use). US4 depends only on US5's checks.

## Parallel Example: User Story 1

No parallel tasks: every story edits the same two files, so T005 then T006 run in order.

## Implementation Strategy

### MVP First

Phases 1 to 4 (immediate upgrades with safe refusals).

### Incremental Delivery

Add US2, then US3, then US4; run `npm test` at each checkpoint.

## Phase 9: Convergence

- [X] T018 Add a test in `tests/change-plan.test.ts` where an annual subscription asks for a monthly plan with a higher price per seat and the change is scheduled, per FR-005 / US2/AC3 (partial)
- [X] T019 Add a test in `tests/change-plan.test.ts` where an immediate upgrade and a trial change to a dearer plan with a lower seat limit are refused, per FR-011 / US5/AC3 (partial)
