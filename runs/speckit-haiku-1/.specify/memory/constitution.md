<!--
Sync Impact Report
- Version change: template (unversioned) -> 1.0.0
- Modified principles: none (initial ratification from template placeholders)
- Added sections: Core Principles (I. Code Quality, II. Testing, III. Maintainability),
  Technology Constraints, Development Workflow, Governance
- Removed sections: template example placeholders
- Deferred TODOs: none. Ratification date set to the date of this run (assumption).
-->

# billing-service Constitution

## Core Principles

### I. Code Quality

Source code in `src/` MUST be strict TypeScript that passes `npm run typecheck` with `strict: true`.
Functions MUST be pure where possible: they take their inputs as arguments and return new values.
Functions that receive a domain object MUST NOT mutate it; they MUST return a new object.
Money MUST be integer cents and dates MUST be ISO `YYYY-MM-DD` strings in UTC. Floating-point
arithmetic MUST NOT be used for money.
Rationale: billing errors are costly and hard to undo; immutable values and integer money remove a whole class of defects.

### II. Testing

Every behaviour rule in a ticket MUST be covered by at least one automated test in `tests/` before the
feature is considered done. Tests MUST be written against the public exports of `src/` and MUST assert
concrete values (amounts, reasons, dates), not only that a call succeeds.
Tests MUST be deterministic: the current date MUST be passed in as an argument, never read from the clock.
`npm test` and `npm run typecheck` MUST both pass before a change is reported as complete.
Rationale: the billing rules are dense with edge cases; each rule needs an executable check to stay correct.

### III. Maintainability

Each exported function MUST have a single clear responsibility. Shared helpers (day counting, period
arithmetic, plan lookup) MUST be reused rather than duplicated. Public types MUST be exported from
`src/` so tests and callers use the same definitions.
New runtime or development dependencies MUST NOT be added without an explicit owner decision recorded in the
feature plan. The stack is TypeScript, Vitest and the TypeScript compiler.
Rationale: a small, dependency-free codebase is cheaper to review, audit and change.

## Technology Constraints

- Language: TypeScript (ES2022, ESNext modules, `strict: true`).
- Test runner: Vitest. Tests live in `tests/` and match `tests/**/*.test.ts`.
- Dependencies: no additions to `package.json` without an owner decision.

## Development Workflow

- Each feature starts from a ticket, followed by a spec, a plan, tasks and implementation.
- Changes are complete only when `npm test` and `npm run typecheck` pass.
- Existing public behaviour MUST NOT change unless the ticket asks for it.

## Governance

This constitution supersedes other practices for this repository. Amendments require a written change to this
file, a version bump under the rules below, and a note in the feature plan that explains the reason.
Versioning follows semantic versioning: MAJOR for removed or redefined principles, MINOR for new principles or
materially expanded guidance, PATCH for wording clarifications.
Every plan and every review MUST check compliance with the principles above. Any complexity that goes against a
principle MUST be justified in the plan's Complexity Tracking section.

**Version**: 1.0.0 | **Ratified**: 2026-12-24 | **Last Amended**: 2026-12-24
