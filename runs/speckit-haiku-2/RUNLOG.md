# RUNLOG: BILL-214 Mid-period plan change (speckit flow)

## Flow executed

1. speckit-constitution: `.specify/memory/constitution.md` v1.0.0 (5 principles: pure logic, integer cents, test-first, branch coverage, simple code).
2. speckit-specify: `specs/001-mid-period-plan-change/spec.md`, checklist `checklists/requirements.md` (all items pass). `.specify/feature.json` written.
3. speckit-plan: `plan.md`, `research.md`, `data-model.md`, `contracts/change-plan.md`, `quickstart.md`. Constitution check passed, no complexity violations.
4. speckit-tasks: `tasks.md` with T001-T028 by user story (US1-US4, refusals, polish).
5. speckit-implement: tests written first (24 failing at red), then `src/subscriptions.ts` implemented; 30 tests green. Added guard and renewal edge-case tests afterwards (34 total). Coverage 100%. Tasks marked [X].
6. speckit-converge round 1: 1 finding (F1, partial, LOW): T003 helpers `pricePerSeat` / `isSameInterval` were marked done but missing. Appended Phase 9 with T029.
7. speckit-implement round 2 (T029): helpers added and used in `changePlan`. Tests still green.
8. speckit-converge round 2: no findings. Result: **Converged**.

## Assumptions

- Unused days = whole days from `today` (inclusive) to `periodEnd` (exclusive). The first day of a period therefore costs the full difference (ticket: "Unused days include today").
- Proration rounding uses integer math: `floor((2n + d) / (2d))`, which is round-half-up for non-negative values.
- Upgrade = same interval and strictly higher price per seat. Equal price per seat on the same interval is a scheduled change (ticket: "lower or equal" is scheduled).
- `changePlan` throws if the subscription's current plan is missing from the catalogue (same behaviour as `periodCharge`). The ticket does not define this case.
- `renew` on a `past_due` subscription keeps its status (unchanged existing behaviour).
- Pending plan equal to the current plan is cancelled (not stored), per ticket.
- Test tasks T004 and T006 asked for direct tests of the private helpers. The helpers are not exported, so their behaviour is tested through `changePlan` (half-up rounding, first-day and mid-period proration). Exporting them only for tests was judged unnecessary.
- No git branch was created; the workspace is not a git-branch flow for this run. The `.git` in the folder was left as is.
- Constitution principle III (test-first) was followed for the feature rules. The guard and renewal edge-case tests were added after implementation, since they cover existing behaviour and the unknown-plan guards.
- The Sync Impact Report at the top of the constitution is kept as the template asked.

## Results

- `npm test`: 34 passed
- `npm run typecheck`: passes
- Coverage (statements / branches / functions / lines): 100% on `src/subscriptions.ts`
