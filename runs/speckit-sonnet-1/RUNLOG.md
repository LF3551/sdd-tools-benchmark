# Run log: BILL-214 (Spec Kit flow)

## Steps
1. speckit-constitution: constitution 1.0.0 written.
2. speckit-specify: `specs/001-change-plan/spec.md` and requirements checklist (16/16).
3. speckit-plan: plan, research, data model, contract, quickstart.
4. speckit-tasks: 17 tasks.
5. speckit-implement: tests first per story, each seen failing, then passing (40 tests).
6. speckit-converge, round 1: two test gaps, appended as T018 and T019.
   - FR-005: no test failed if only monthly-to-annual switches were scheduled.
   - FR-011: no test refused an immediate upgrade or a dearer trial change for seats.
   Implemented (43 tests). Round 2: Converged, `tasks.md` not modified.

No `.specify/extensions.yml`, so no hooks ran.

## Assumptions
- `today` is inside the current period, as the ticket says; it is not validated.
- A current `planId` missing from `plans` is corrupt data and throws `Unknown plan: <id>`, as
  `renew` does. `unknown_plan` refers to the requested plan.
- The seat limit also applies to cancelling a pending change (checked against the current plan).
- A pending plan still exists and fits the seats at renewal. `renew` does not re-check seats; it
  throws if the pending plan is gone.
- Constitution ratification date is the day of this run (2026-12-24).
- `.gitignore` gained `dist/`, `build/`, `*.log`, `.env*` (setup step of speckit-implement).

## Noticed, not changed
- `nextPeriodStart` overflows at month ends (31 January plus one month gives 3 March).

## Deviation
- While checking the round 1 finding, a temporary copy of `src/subscriptions.ts` was written to
  `../_bk.ts`, one level above the project folder, then restored from and deleted.
