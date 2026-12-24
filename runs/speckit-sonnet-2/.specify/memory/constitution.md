<!--
Sync Impact Report
- Version change: template (unfilled) -> 1.0.0
- Modified principles: none (first adoption)
- Added sections: Core Principles I-III, Technical Constraints, Development Workflow, Governance
- Removed sections: two unused principle slots of the template (the input asked for three themes)
- Follow-up TODOs: none. Ratification date assumed to be the date of first adoption.
-->

# Billing Service Constitution

## Core Principles

### I. Code Quality
- Code MUST pass the TypeScript strict type check with no errors.
- Money MUST be handled in integer cents. A rounding rule MUST be computed with integer
  arithmetic so that the result is exact.
- Operations on domain objects MUST NOT modify their inputs; they return new objects.
- Expected business refusals MUST be returned as typed results. Exceptions are reserved for
  programming or data-integrity errors.

Rationale: billing mistakes cost customers money and are hard to reverse.

### II. Testing (NON-NEGOTIABLE)
- Every business rule MUST have at least one automated test in `tests/` that fails when the rule
  is broken.
- Tests MUST be written before the implementation they cover and seen failing first.
- Boundaries (equal prices, first and last day of a period, seat limit, rounding at half a cent)
  MUST be tested explicitly.
- `npm test` and `npm run typecheck` MUST pass before work is called finished.

Rationale: rules that are not tested at their boundaries regress silently.

### III. Maintainability
- Existing helpers and conventions MUST be reused before new ones are added.
- A new dependency MUST NOT be added without a written justification in the plan.
- The simplest design that satisfies the requirements MUST be preferred; no speculative options.
- Public functions and non-obvious rules MUST carry a short comment stating the intent.

Rationale: a small module stays safe to change only while it stays easy to read.

## Technical Constraints

TypeScript (ES modules, strict mode) and Vitest. Dates are ISO `YYYY-MM-DD` strings in UTC.
Money is in integer cents.

## Development Workflow

Specification, plan, tasks, implementation, then convergence against the specification.
Assumptions taken where the request is silent MUST be recorded in the specification and in
`RUNLOG.md`.

## Governance

This constitution takes precedence over other practices in this repository. An amendment is made
by editing this file with a version bump: MAJOR for removing or redefining a principle, MINOR for
a new principle or materially expanded guidance, PATCH for clarifications. Each plan and each
review MUST check compliance; any deviation MUST be justified in the plan.

**Version**: 1.0.0 | **Ratified**: 2026-12-24 | **Last Amended**: 2026-12-24
