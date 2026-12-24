<!--
Sync Impact Report
- Version change: none (unfilled template) -> 1.0.0
- Modified principles: none (first adoption)
- Added principles: I. Code Quality; II. Tested Behaviour (NON-NEGOTIABLE);
  III. Maintainability and Simplicity; IV. Exact Money and Dates;
  V. Predictable, Side-Effect-Free Operations
- Added sections: Technical Constraints; Development Workflow and Quality Gates; Governance
- Removed sections: none
- Follow-up TODOs: none
-->
# Billing Service Constitution

## Core Principles

### I. Code Quality
- Code MUST pass strict type checking with no errors and no type suppressions (`any` casts,
  `@ts-ignore`, `@ts-expect-error`).
- Public functions and types MUST have explicit signatures; expected refusals MUST be returned as
  typed results, not thrown. Exceptions are reserved for broken preconditions and corrupt data.
- Names MUST use the domain vocabulary (plan, seat, period, renewal).

Rationale: billing mistakes cost customers money; the type system is the cheapest reviewer.

### II. Tested Behaviour (NON-NEGOTIABLE)
- Every business rule MUST be covered by at least one automated test that fails if the rule is
  broken.
- Boundaries (first and last day of a period, rounding halves, seat limits, equal prices) and the
  precedence between refusals MUST be tested explicitly.
- Tests for a rule MUST be written before the rule is implemented.
- Existing tests MUST keep passing unmodified unless the specified behaviour changes.

Rationale: rules from product are only guaranteed while a test holds them in place.

### III. Maintainability and Simplicity
- New behaviour MUST live in the module that already owns the concept and reuse its helpers.
- No new dependency, layer or abstraction MUST be added without a written justification in the
  plan's Complexity Tracking table.
- Code MUST implement only what the specification asks for.

Rationale: a small module that reads top to bottom is easier to change safely.

### IV. Exact Money and Dates
- Money MUST be held in integer cents; any rounding MUST follow a stated rule and happen once, at
  the end of a calculation.
- Dates MUST be ISO strings interpreted in UTC. Domain functions MUST NOT read the system clock;
  "today" is passed in.

Rationale: results must be reproducible and independent of the machine that computes them.

### V. Predictable, Side-Effect-Free Operations
- Domain functions MUST NOT modify their arguments; they return new objects.
- The same input MUST produce the same output.

Rationale: callers decide what to persist, so a refused or abandoned operation leaves no trace.

## Technical Constraints

- TypeScript and Vitest are the stack. Runtime dependencies are not used.
- Source lives in `src/`, tests in `tests/`.

## Development Workflow and Quality Gates

- Work follows specify, plan, tasks, implement, converge.
- A feature is done only when `npm test` and `npm run typecheck` both pass.
- Assumptions made where the request is silent MUST be written down.

## Governance

This constitution takes precedence over other practices in this repository.

- **Amendment**: change this file, record the change in a Sync Impact Report and bump the version.
- **Versioning**: MAJOR for removing or redefining a principle, MINOR for adding a principle or
  section, PATCH for clarifications.
- **Compliance**: every plan MUST include a Constitution Check, and every convergence or review
  MUST treat a violated MUST as the highest-severity finding.

**Version**: 1.0.0 | **Ratified**: 2026-12-24 | **Last Amended**: 2026-12-24
