<!--
SYNC IMPACT REPORT
Version change: template (unversioned) -> 1.0.0
Modified principles: none (initial ratification; template placeholders replaced)
Added sections: Core Principles (5), Technical Constraints, Development Workflow, Governance
Removed sections: none
Deferred TODOs: none
-->

# billing-service Constitution

## Core Principles

### I. Pure, Explicit Domain Logic

Billing rules live in pure functions that take their inputs as arguments and return new values.
Functions MUST NOT read the clock, the database, the network, or module-level mutable state; the
caller passes the current date (`today`) and the plan catalogue (`plans`) explicitly.
Input objects MUST NOT be mutated; every state change returns a new object.
Rationale: pure functions are deterministic, trivially testable, and safe to reuse from any caller.

### II. Money Is Integer Cents

All monetary amounts MUST be integer cents. Floating-point arithmetic MUST NOT be used to
store or compare money. Any proration or rounding MUST be done with integer math or an explicit
rounding rule that is named in code and covered by a test (for example "round to nearest cent,
half up"). Rationale: floating-point drift produces off-by-one-cent charges that customers and
auditors notice.

### III. Test-First for Business Rules (NON-NEGOTIABLE)

Every business rule MUST have a failing test written before its implementation. Each rule from a
ticket maps to at least one named test case. A change is complete only when its new tests pass
and all existing tests still pass. Bug fixes MUST begin with a regression test that reproduces the
bug. Rationale: tests written after the code tend to describe what the code does rather than what
the product requires.

### IV. Complete Branch Coverage of Changed Logic

Every branch of new or modified logic MUST be exercised by a test, including refusal paths and
error results. Public functions MUST have tests for each documented outcome. Coverage gaps in
changed code MUST be closed before a change is considered done. Rationale: the rules in this
domain are dense with exceptions, and unexercised branches are where billing errors hide.

### V. Simple, Maintainable Code

Code MUST prefer the simplest design that satisfies the stated rules. New dependencies MUST NOT
be added without an explicit, recorded justification. Functions SHOULD stay short and do one
thing; duplicated rule logic MUST be extracted into a single named helper. Types MUST be explicit
at module boundaries, and discriminated unions MUST be used for results with more than one
outcome. Rationale: a small, readable core is cheaper to change safely over time.

## Technical Constraints

- Language and runtime: TypeScript in strict mode (`"strict": true`), ES modules, Node.js.
- Test runner: Vitest. Tests live under `tests/` and are named `*.test.ts`.
- Type checking: `npm run typecheck` MUST pass with zero errors.
- Dependencies: the project MUST keep its existing dependency set. Adding a runtime or
  development dependency requires an amendment-level justification in the plan.
- Dates are ISO `YYYY-MM-DD` strings in UTC. Time-zone-aware logic MUST NOT be introduced
  without a constitution amendment.

## Development Workflow

- Every change follows the spec-driven flow: specification, plan, tasks, implementation, and
  convergence review.
- Before a change is reported as done, `npm test` and `npm run typecheck` MUST both pass.
- The ticket file (for example `TICKET.md`) is the source of product intent and MUST NOT be edited
  by the implementation work.
- Each implementation step MUST leave the repository in a state where the full test suite passes.

## Governance

This constitution supersedes all other development practices in this repository. Plans, tasks,
and reviews MUST verify compliance with the principles above; any violation MUST be either fixed
or justified in writing in the plan's complexity tracking.

Amendments require a written proposal that states the change and its rationale, updates this
file, and updates the version below. Versioning follows semantic versioning:
- MAJOR: a principle is removed or redefined in a backward-incompatible way.
- MINOR: a principle or section is added, or existing guidance is materially expanded.
- PATCH: wording clarifications and non-semantic refinements.

Compliance is reviewed during the convergence step of every change.

**Version**: 1.0.0 | **Ratified**: 2026-12-24 | **Last Amended**: 2026-12-24
