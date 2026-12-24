<!--
Sync Impact Report (temporary; remove before committing)
- Version change: unfilled template -> 1.0.0
- Modified principles: none (first adoption)
- Added: I. Code Quality, II. Testing, III. Maintainability; Technical Constraints;
  Development Workflow; Governance
- Removed: the template's fourth and fifth principle slots (the input asked for three focus areas)
- Follow-up TODOs: none
-->

# Billing Service Constitution

## Core Principles

### I. Code Quality

- Code MUST pass `npm run typecheck` under TypeScript strict mode, without `any` casts or
  suppression comments.
- Money MUST be integer cents. Dates MUST be ISO `YYYY-MM-DD` strings interpreted in UTC.
- Functions that change domain objects MUST return new objects and MUST NOT modify their inputs.
- Expected business refusals MUST be returned as typed results. Exceptions are reserved for
  programming errors and broken data.

Rationale: billing mistakes cost customers money and are hard to detect afterwards.

### II. Testing (NON-NEGOTIABLE)

- Every business rule MUST have at least one Vitest test in `tests/` that fails without it.
- Money rules MUST be tested with exact expected cents, including rounding boundaries.
- Refusals and their precedence MUST be tested.
- Tests MUST be deterministic: dates are passed in, never read from the system clock.
- `npm test` MUST pass before work is considered done.

Rationale: the rules come from product, and tests are the record that they are honoured.

### III. Maintainability

- The simplest design that satisfies the requirements MUST be chosen; speculative options and
  abstractions are not allowed.
- Existing helpers MUST be reused instead of duplicated.
- New runtime or development dependencies MUST NOT be added without a written justification.
- Existing public behaviour MUST stay unchanged unless a requirement changes it.
- Names MUST use the domain language of the ticket; comments explain why, not what.

Rationale: a small module stays safe to change only while it stays small and consistent.

## Technical Constraints

- Language: TypeScript (ES modules). Test runner: Vitest.
- The subscription module is a pure library: no I/O, storage or network access.

## Development Workflow

- Work flows through specification, plan, tasks, implementation and convergence.
- Tests for a rule are written before or together with its implementation.
- Quality gates before completion: `npm test` and `npm run typecheck` both pass.

## Governance

This constitution takes precedence over other practices in this project.

- Amendments are made by editing this file, with the reason recorded in the change.
- Versioning is semantic: MAJOR for removed or redefined principles, MINOR for new or materially
  expanded guidance, PATCH for wording.
- Every plan and review MUST check compliance; any deviation MUST be justified in the plan.

**Version**: 1.0.0 | **Ratified**: 2026-12-24 | **Last Amended**: 2026-12-24
