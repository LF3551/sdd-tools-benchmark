# Tasks: Mid-Period Plan Change (BILL-214)

**Input**: Design documents from `/specs/001-change-plan/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/change-plan.md, quickstart.md

**Tests**: Requested. TICKET.md "Done when" requires tests in `tests/` and passing `npm test` and `npm run typecheck`. Tests are written before the implementation task of each story.

**Organization**: Tasks are grouped by user story so each story can be implemented and tested on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: user story from spec.md (US1 to US4)

Note: all implementation tasks change `src/subscriptions.ts` and all new tests go to `tests/change-plan.test.ts`, so almost no tasks are marked [P]. They run in ID order.

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Confirm the baseline before any change.

- [X] T001 Run `npm test` and `npm run typecheck` on the unchanged repository (`package.json`) and record that both pass

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Types, proration rounding, and refusal ordering that every user story uses.

**CRITICAL**: No user story work starts until this phase is complete.

- [X] T002 Add optional `pendingPlanId?: string` to `Subscription`, and export `ChangeRefusal` and `ChangeResult` types in `src/subscriptions.ts` (see `data-model.md`, Subscription.pendingPlanId and ChangeRefusal, ChangeResult)
- [X] T003 Add and export `prorateCents(diffCents, seats, unusedDays, daysInPeriod)` with integer half-up rounding in `src/subscriptions.ts` (see `research.md` Decision 1; `Math.floor((2 * num + den) / (2 * den))`)
- [X] T004 Add a non-exported `checkChange` helper returning the first refusal in the order `unknown_plan`, `not_allowed`, `same_plan`, `too_many_seats` in `src/subscriptions.ts` (see `spec.md` FR-016, `contracts/change-plan.md`)
- [X] T005 Create `tests/change-plan.test.ts` with shared fixtures: an active monthly Starter subscription with 3 seats, period 2026-03-01 to 2026-04-01, and a helper that builds variants without mutating the fixture, in `tests/change-plan.test.ts`

**Checkpoint**: Types and helpers exist; `npm run typecheck` passes.

---

## Phase 3: User Story 1 - Upgrade mid-period with a prorated charge (Priority: P1) MVP

**Goal**: An upgrade on the same interval applies at once, charges the prorated difference, and keeps the period dates.

**Independent Test**: Monthly Starter (3 seats) to monthly Team on 2026-03-16 returns ok, `effective: 'now'`, charge 2323 cents, plan Team, period unchanged.

### Tests for User Story 1

- [X] T006 [US1] Write failing tests for upgrade in `tests/change-plan.test.ts`: charge 2323 on 2026-03-16; full difference on 2026-03-01 (charge 4500); last day charge is one day's share; `periodStart` and `periodEnd` unchanged; input subscription not modified; `effective` `'now'`
- [X] T007 [P] [US1] Write failing unit tests for `prorateCents` in `tests/change-plan.test.ts`: half-up case (exact half cent rounds up), exact integer case, zero unused days gives 0

### Implementation for User Story 1

- [X] T008 [US1] Implement the upgrade branch of `changePlan` (same interval, strictly higher `priceCents`, immediate, prorated charge, clears `pendingPlanId`) in `src/subscriptions.ts`
- [X] T009 [US1] Export `changePlan` from `src/subscriptions.ts` as the ticket signature, so T006 and T007 can run against it

**Checkpoint**: US1 tests pass on their own.

---

## Phase 4: User Story 2 - Downgrade or interval switch is scheduled for renewal (Priority: P1)

**Goal**: Downgrades, equal-price moves, and interval switches are scheduled with no charge and no refund.

**Independent Test**: Monthly Team to monthly Starter returns charge 0, `effective: 'renewal'`, plan Team, `pendingPlanId: 'starter-month'`.

### Tests for User Story 2

- [X] T010 [US2] Write failing tests in `tests/change-plan.test.ts`: downgrade is scheduled with charge 0; equal price per seat on the same interval is scheduled; monthly to annual is scheduled even when the total is higher; plan id unchanged; `effective` `'renewal'`; input not modified

### Implementation for User Story 2

- [X] T011 [US2] Implement the schedule branch of `changePlan` (set `pendingPlanId`, charge 0, `effective: 'renewal'`) in `src/subscriptions.ts`

**Checkpoint**: US1 and US2 both pass.

---

## Phase 5: User Story 3 - Pending change lifecycle and renewal (Priority: P2)

**Goal**: At most one pending change; `same_plan` for the pending plan; the current plan cancels a pending change; renewal applies the pending plan.

**Independent Test**: Schedule a change, replace it, cancel it by requesting the current plan, and renew a subscription with a pending plan.

### Tests for User Story 3

- [X] T012 [US3] Write failing tests in `tests/change-plan.test.ts`: a new scheduled change replaces the old pending one; requesting the pending plan returns `same_plan`; requesting the current plan with a pending change returns ok, charge 0, `effective` `'now'`, no `pendingPlanId`; requesting the current plan with nothing pending returns `same_plan`; an immediate upgrade clears a pending change
- [X] T013 [US3] Write failing tests for `renew` in `tests/change-plan.test.ts`: renewal with a pending plan runs on the pending plan (period from old `periodEnd`, interval of the pending plan), charges pending price times seats, removes `pendingPlanId`; renewal without a pending plan is unchanged

### Implementation for User Story 3

- [X] T014 [US3] Implement pending replacement and the cancel-pending branch of `changePlan` in `src/subscriptions.ts`
- [X] T015 [US3] Extend `renew` in `src/subscriptions.ts` to apply `pendingPlanId` (plan, interval, charge, clear field), keeping behaviour unchanged when nothing is pending

**Checkpoint**: US1 to US3 pass.

---

## Phase 6: User Story 4 - Trials, refusals, and seat limits (Priority: P2)

**Goal**: Trials change free and immediately; cancelled and past-due subscriptions are refused; seat limits and refusal order are enforced.

**Independent Test**: Trial upgrade and downgrade (charge 0, immediate), cancelled request (`not_allowed`), too many seats (`too_many_seats`), unknown plan (`unknown_plan`), check order.

### Tests for User Story 4

- [X] T016 [US4] Write failing tests in `tests/change-plan.test.ts`: trialing upgrade, downgrade and interval switch are immediate with charge 0; trial end and period unchanged; trial never gets `pendingPlanId`; `cancelled` and `past_due` return `not_allowed`; 30 seats to Starter returns `too_many_seats` for immediate, scheduled and trial changes; unknown plan id returns `unknown_plan`; a cancelled subscription asking for an unknown plan returns `unknown_plan`; `same_plan` precedes `too_many_seats`

### Implementation for User Story 4

- [X] T017 [US4] Implement the trial branch in `changePlan` (immediate, charge 0, no pending) and wire `checkChange` into `changePlan` in `src/subscriptions.ts`

**Checkpoint**: All four stories pass on their own.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [X] T018 Confirm the existing tests in `tests/subscriptions.test.ts` pass without edits to their assertions
- [X] T019 Run `npm test` and `npm run typecheck` on the full change and record results in `RUNLOG.md`

---

## Dependencies & Execution Order

- Phase 1 has no dependencies. Phase 2 blocks all user stories.
- US1 (Phase 3) is the MVP; US2 and US3 depend on the `changePlan` skeleton from US1 (T009). US4 depends on `checkChange` (T004) and the branches from US1 to US3.
- Within each story, tests come before the implementation task.
- Implementation tasks T008, T011, T014, T015, T017 all edit `src/subscriptions.ts` and therefore run sequentially.

### Story completion order

US1 (P1) -> US2 (P1) -> US3 (P2) -> US4 (P2) -> Polish

## Parallel Example

Within Phase 3, after T006 is written:

```text
T007 [US1] prorateCents unit tests in tests/change-plan.test.ts
```

Tests for different stories are added to the same file, so they are written in order rather than in parallel.

## Implementation Strategy

### MVP first (User Story 1 only)

1. Phase 1 and Phase 2
2. Phase 3 (upgrade with proration)
3. Stop and validate: `npm test` for the US1 tests and `npm run typecheck`

### Incremental delivery

1. US1 (upgrade) as above
2. US2 (scheduling), then US3 (pending lifecycle and renewal)
3. US4 (trials, refusals, seats)
4. Polish
