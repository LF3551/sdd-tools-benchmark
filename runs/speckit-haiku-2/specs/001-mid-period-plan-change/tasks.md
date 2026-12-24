# Tasks: Mid-Period Plan Change

**Input**: Design documents from `/specs/001-mid-period-plan-change/`

**Prerequisites**: plan.md (required), spec.md (required), research.md, data-model.md, contracts/, quickstart.md

**Tests**: REQUIRED. The constitution (Principle III, IV) mandates test-first for every business rule and full branch coverage of changed logic.

**Organization**: Tasks are grouped by user story. All code lives in `src/subscriptions.ts`; all tests live in `tests/subscriptions.test.ts`. Because both files are shared, tasks inside a story run sequentially; the `[P]` marker is used only where files differ.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1, US2, US3, US4)

## Path Conventions

- Source: `src/subscriptions.ts`
- Tests: `tests/subscriptions.test.ts`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Shared types and helpers needed by every story. No new dependencies.

- [X] T001 Add optional `pendingPlanId?: string` field to the `Subscription` interface in src/subscriptions.ts (see data-model.md, Subscription.pendingPlanId)
- [X] T002 Add the `ChangeResult` discriminated union type exported from src/subscriptions.ts (see contracts/change-plan.md)
- [X] T003 Add private helper `pricePerSeat` / `isSameInterval` lookups and a half-up integer division helper `roundHalfUpDiv` in src/subscriptions.ts

**Checkpoint**: Types compile (`npm run typecheck`), existing tests still pass (`npm test`).

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Period arithmetic used by upgrade proration and by renewal.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T004 [P] Write failing tests for `unusedDays` (today inclusive up to periodEnd) and `periodLength` in tests/subscriptions.test.ts
- [X] T005 Implement `unusedDays` and `periodLength` helpers using existing `daysBetween` in src/subscriptions.ts
- [X] T006 Write failing tests for `roundHalfUpDiv` (exact, .5 rounds up, just below .5 rounds down) in tests/subscriptions.test.ts
- [X] T007 Implement `roundHalfUpDiv` for non-negative integers in src/subscriptions.ts

**Checkpoint**: Helper tests pass; `changePlan` can now be built on them.

---

## Phase 3: User Story 1 - Upgrade immediately with a prorated charge (Priority: P1) 🎯 MVP

**Goal**: A higher price-per-seat move on the same interval applies now and charges the prorated difference.

**Independent Test**: An active team-month subscription with 4 seats moved to business-month on day 1 returns `ok: true`, `effective: 'now'`, `chargeCents: 10000`, and unchanged period dates.

### Tests for User Story 1 (write first, must fail)

- [X] T008 [US1] Write failing tests for upgrade proration in tests/subscriptions.test.ts: mid-period charge equals (new − old) × seats × unused days ÷ period days rounded half up; first-day change costs the full difference; period dates unchanged; input not mutated (FR-004, FR-002, SC-002, SC-003)
- [X] T009 [US1] Write failing test that an upgrade removes an existing pending change in tests/subscriptions.test.ts (FR-007)

### Implementation for User Story 1

- [X] T010 [US1] Create the `changePlan` export skeleton with validation order `unknown_plan` → `not_allowed` → `same_plan` → `too_many_seats` in src/subscriptions.ts (FR-001, FR-010, FR-013)
- [X] T011 [US1] Implement the immediate upgrade branch (same interval, higher price per seat) returning the new subscription, prorated charge, and `effective: 'now'`, with `pendingPlanId` cleared in src/subscriptions.ts (FR-004, FR-007)

**Checkpoint**: User Story 1 tests pass; the upgrade path works on its own.

---

## Phase 4: User Story 2 - Downgrade at renewal without refund (Priority: P1)

**Goal**: Lower-or-equal price per seat on the same interval is scheduled, never refunded.

**Independent Test**: A team-month active subscription moved to starter-month returns `ok: true`, `chargeCents: 0`, `effective: 'renewal'`, keeps `planId`, and sets `pendingPlanId`.

### Tests for User Story 2 (write first, must fail)

- [X] T012 [US2] Write failing tests in tests/subscriptions.test.ts: downgrade to a lower price schedules with charge 0 and keeps the current plan; equal price per seat on the same interval is also scheduled (FR-005)
- [X] T013 [US2] Write failing tests in tests/subscriptions.test.ts: a new scheduled change replaces the existing pending one; requesting the already pending plan returns `same_plan` (FR-007, FR-008)

### Implementation for User Story 2

- [X] T014 [US2] Implement the scheduled downgrade branch and pending replacement logic in src/subscriptions.ts (FR-005, FR-007, FR-008)

**Checkpoint**: User Stories 1 and 2 both pass independently.

---

## Phase 5: User Story 3 - Switch interval and cancel a pending change (Priority: P2)

**Goal**: Monthly/annual switches are always scheduled; asking for the current plan cancels a pending change.

**Independent Test**: A team-month subscription moved to team-year returns `effective: 'renewal'`, charge 0 even though the annual price per seat is higher; a pending change then cancelled by requesting the current plan returns `effective: 'now'` with no `pendingPlanId`.

### Tests for User Story 3 (write first, must fail)

- [X] T015 [US3] Write failing tests in tests/subscriptions.test.ts: interval switch is scheduled even when the new price is higher (FR-006)
- [X] T016 [US3] Write failing tests in tests/subscriptions.test.ts: requesting the current plan with a pending change cancels it with charge 0 and `effective: 'now'`; with no pending change it returns `same_plan` (FR-009)

### Implementation for User Story 3

- [X] T017 [US3] Implement the interval-switch scheduling rule and the cancel-pending branch in src/subscriptions.ts (FR-006, FR-009)

**Checkpoint**: User Stories 1–3 pass independently.

---

## Phase 6: User Story 4 - Trials are free and renewal applies the pending plan (Priority: P2)

**Goal**: Trialing subscriptions change immediately at zero cost; renewal applies a pending change with the pending plan's period length and price.

**Independent Test**: A trialing subscription moved to business-year returns `effective: 'now'`, charge 0, trial end and period dates unchanged. A subscription with a pending annual plan renewed returns the annual period length and charge.

### Tests for User Story 4 (write first, must fail)

- [X] T018 [US4] Write failing tests in tests/subscriptions.test.ts: any change on a trialing subscription applies now at charge 0, keeps `trialEnd` and period dates, and leaves no pending change (FR-011)
- [X] T019 [US4] Write failing tests in tests/subscriptions.test.ts: `renew` applies the pending plan, uses the pending plan's interval for the period length, charges pending price × seats, and removes `pendingPlanId`; `renew` with no pending plan is unchanged (FR-014)

### Implementation for User Story 4

- [X] T020 [US4] Implement the trial branch in `changePlan` in src/subscriptions.ts (FR-011)
- [X] T021 [US4] Extend `renew` to apply `pendingPlanId` and clear it in src/subscriptions.ts (FR-014)

**Checkpoint**: All four stories pass independently.

---

## Phase 7: Refusals and Edge Cases (cross-story)

**Purpose**: Cover every refusal path and the status/seat rules from the spec, required by constitution Principle IV.

- [X] T022 Write failing tests in tests/subscriptions.test.ts: `not_allowed` for cancelled and past_due subscriptions; `unknown_plan` takes priority over all other reasons (FR-010, FR-013)
- [X] T023 Write failing tests in tests/subscriptions.test.ts: `too_many_seats` for immediate, scheduled, and trial changes (FR-012)
- [X] T024 Write failing test in tests/subscriptions.test.ts: a refusal returns `ok: false` with the single documented reason and does not change the input (FR-002)
- [X] T025 Implement the `not_allowed` and `too_many_seats` checks in src/subscriptions.ts so that every refusal path returns in the documented priority (FR-010, FR-012, FR-013)

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Coverage, cleanup, and final verification.

- [X] T026 [P] Remove any duplicated rule logic in src/subscriptions.ts into the named helpers from Phase 1–2; keep functions short (constitution Principle V)
- [X] T027 Run `npm run coverage` and confirm every new branch in src/subscriptions.ts is covered; add tests for any uncovered branch in tests/subscriptions.test.ts
- [X] T028 Run `npm test` and `npm run typecheck` and confirm both pass (SC-001, SC-004)

---

## Dependencies & Execution Order

- Phase 1 (types, helpers) → Phase 2 (period arithmetic) → user stories.
- US1 and US2 (both P1) must complete before US3 and US4 (P2), because `changePlan` branches build on the same validation skeleton.
- Within each story: tests first (must fail), then implementation.
- Phase 7 depends on all stories; Phase 8 depends on Phase 7.

### Parallel Opportunities

- T004 and T006 touch only test additions and may be written in parallel with other test drafting; implementation tasks are sequential because they share `src/subscriptions.ts`.

## Implementation Strategy

- **MVP**: Phases 1–3 (User Story 1 with its foundations). Upgrades alone deliver value.
- Then add stories in priority order; each story's tests must pass before the next starts.
- Final gate: Phase 8 (`npm test`, `npm run typecheck`).

---

## Phase 9: Convergence

**Purpose**: Gaps found by `/speckit-converge` between the spec, plan, and tasks and the current code.

- [X] T029 Add private helpers `pricePerSeat` and `isSameInterval` in src/subscriptions.ts and use them in `changePlan` in place of the inline comparisons, keeping all existing tests green per plan Technical Context and tasks T003 (partial)
