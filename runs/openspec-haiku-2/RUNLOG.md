# RUNLOG

## Flow

- openspec-propose: change `change-plan-mid-period` created with proposal, specs, design, tasks (validated).
- openspec-apply-change: 15/15 tasks implemented and checked off in one pass; tests and typecheck run at the end.
- openspec-archive-change: delta spec synced to the new main spec `openspec/specs/subscription-plan-change/spec.md`
  (ADDED only, new capability), then the change moved to `openspec/changes/archive/2026-12-24-change-plan-mid-period`.

## Assumptions

- Upgrade = same billing interval and strictly higher `priceCents`. Equal or lower price, or a different interval, is scheduled.
- Price comparison across different plans uses `priceCents` per seat (the ticket says "price per seat").
- A trial cannot have a pending change; trial changes never set `pendingPlanId`.
- `same_plan` on the current plan with nothing pending is refused. The cancel path (current plan with a pending change) returns `effective: 'now'`, charge 0.
- The seat check runs after `same_plan` and before the trial/scheduled/upgrade split, so it applies to all change kinds, including trials and the pending cancel is not seat-checked (the subscription is already on the current plan).
- Proration: unused days = days from `today` to `periodEnd` (inclusive of today), clamped to `[0, periodDays]`. The clamp is not in the ticket; it only matters for a `today` outside the period.
- Rounding is half-up on exact integer arithmetic, not floating point.
- `changePlan` throws if the subscription's current plan id is unknown, as `renew` already does. The ticket does not define this case.
- `renew` throws if the pending plan id is unknown, same style as the existing unknown-plan error.
- A new capability name `subscription-plan-change` was chosen; no existing capability specs exist in the repo.
- Tests for `changePlan` live in a new file `tests/change-plan.test.ts`; renewal tests were added to `tests/subscriptions.test.ts`.
