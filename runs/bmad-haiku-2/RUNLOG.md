# RUNLOG: BILL-214 change plan mid-period

## Steps
- `bmad setup`: first install, status `created`, defaults accepted unattended (`core-tools.design_system` empty, `method.repo_topology` monorepo). `_bmad/` is untracked and was not committed.
- `bmad-agent-dev` (BUILD, `workflow.interactive=false`): implemented TICKET.md.

## Assumptions
- Branch: the repo was on `main`, and the BUILD reference stops on `main` without consent. I created the branch `bill-214-change-plan` from `main` and committed there. No push.
- Commit: BMad finalize defaults to a local commit. The commit is on the feature branch only.
- Price comparison for upgrade vs downgrade uses `priceCents` per seat as stated in the ticket. An equal price on the same interval counts as a downgrade (scheduled).
- A trial check runs before the current-plan lookup, so a trial never needs the current plan to exist.
- Cancelling a pending change skips the seat check, because it returns to the current plan.
- Upgrade rounding uses integer arithmetic: `floor((2n + d) / 2d)`, which rounds halves up with no float error.
- `today` is not validated. A date outside the period is not guarded and yields whatever the day arithmetic gives.
- `renew` on a pending change does not re-check seats against the pending plan (no seat-change function exists, and the check happened when the change was scheduled).
- `renew` on a `past_due` subscription keeps the existing behaviour (not specified by the ticket).
- Tests go in a new file `tests/change-plan.test.ts`, separate from `tests/subscriptions.test.ts`, which is unchanged.

## Verification
- `npm test`: 2 files, 33 tests passed (5 existing, 28 new).
- `npm run typecheck`: exit 0.
- Mutation check: replacing the half-up rounding with `Math.floor` makes the "rounds half up" test fail. The source was restored and re-verified.
