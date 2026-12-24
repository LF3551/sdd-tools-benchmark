<!--
Sync Impact Report
- Version change: template (unversioned) -> 1.0.0
- Modified principles: none (initial ratification from template slots)
- Added principles: I. Code Quality, II. Testing, III. Maintainability, IV. Simplicity and Explicit Behaviour
- Added sections: Technology Constraints, Development Workflow, Governance
- Removed sections: template example comments
- Follow-up TODOs: none
-->

# billing-service Constitution

## Core Principles

### I. Code Quality
Every file under `src/` and `tests/` MUST compile under `strict` TypeScript with no `any`,
no non-null assertions, and no ignored errors. Public functions MUST have explicit parameter
and return types. Money MUST be handled as integer cents; floating-point arithmetic MUST NOT
be used for amounts. Rounding rules MUST be implemented in one named helper, not repeated inline.
Rationale: billing mistakes are expensive and hard to notice; the type system and integer
money are the cheapest defence.

### II. Testing
Every behavioural rule in a ticket MUST have at least one automated test in `tests/` that
fails before the change and passes after it. Each refusal reason and each branch of a
decision (for example immediate versus scheduled) MUST be covered by a test. Tests MUST be
deterministic: dates are passed in as parameters, never read from the system clock. Tests
MUST NOT depend on each other's order or shared mutable state. `npm test` and
`npm run typecheck` MUST pass before a change is considered done.

### III. Maintainability
Functions MUST be pure where the domain allows it: they MUST NOT mutate their inputs and MUST
return new objects. Each module MUST have one clear responsibility; `src/subscriptions.ts`
owns subscription rules and MUST NOT import from test code. Names MUST describe billing
meaning (for example `chargeCents`, `pendingPlanId`), not implementation detail. Duplicated
logic MUST be extracted once it appears in a second place.

### IV. Simplicity and Explicit Behaviour
Solutions MUST use the smallest design that satisfies the ticket. New runtime dependencies
MUST NOT be added without a recorded justification in the plan. Refusals of a request to change a
subscription MUST be expressed as explicit, typed results (discriminated unions with a `reason`),
not as thrown exceptions, so callers must handle each case. Exceptions remain for invalid stored
data and for guards that already existed before this principle (for example `renew` on a cancelled
subscription). Hypothetical features that no ticket asks for
MUST NOT be built.

## Technology Constraints

- Language: TypeScript (`strict`), ES modules, target ES2022.
- Test runner: Vitest. Test files live in `tests/` and end in `.test.ts`.
- Type check: `tsc --noEmit` through `npm run typecheck`.
- Dependencies: no new runtime or development dependencies without a plan-level justification.
- Money is integer cents; dates are ISO `YYYY-MM-DD` strings in UTC.

## Development Workflow

- Work follows the spec-driven flow: specify, plan, tasks, implement, converge.
- A change is complete only when `npm test` and `npm run typecheck` both pass.
- Changes to shared types (`Subscription`, `Plan`) MUST keep existing tests passing without
  edits to their assertions, unless the ticket explicitly changes that behaviour.
- Every task MUST be traceable to a requirement in the spec.

## Governance

This constitution supersedes other practices for this repository. Every plan and review MUST
check compliance with the principles above; any violation MUST be fixed or explicitly justified
in the plan's complexity table.

Amendments require a written change to this file, a version bump, and a note in the Sync Impact
Report. Versioning follows semantic rules: MAJOR for removed or redefined principles, MINOR for
new principles or materially expanded guidance, PATCH for wording clarifications.

**Version**: 1.0.0 | **Ratified**: 2026-12-24 | **Last Amended**: 2026-12-24
