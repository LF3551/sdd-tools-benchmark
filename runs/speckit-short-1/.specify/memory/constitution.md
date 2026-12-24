<!--
Sync Impact Report
- Version change: template (unversioned) -> 1.0.0 (first ratification)
- Modified principles: none (all new)
- Added principles: I. Code Quality, II. Testing, III. Maintainability, IV. Money and Date Safety,
  V. Simplicity and Compatibility
- Added sections: Technical Constraints, Development Workflow and Quality Gates, Governance
- Removed sections: none
- Follow-up TODOs: none
-->

# Billing Service Constitution

## Core Principles

### I. Code Quality

- All code MUST compile under TypeScript `strict` mode; `any` and unchecked casts MUST NOT be used.
- Domain functions MUST be pure: inputs are never mutated, and results are returned as new values.
- Invalid input MUST raise an `Error` with a message that names the problem. Silent fallbacks are
  forbidden.

Rationale: billing code that mutates or guesses produces charges nobody can explain.

### II. Testing

- Every new or changed behaviour MUST be covered by a Vitest test in `tests/`.
- Money calculations MUST be asserted with exact cent values, not ranges or truthiness.
- Each rejection path MUST have its own test.
- Existing tests MUST keep passing without being weakened.

Rationale: an exact expected value is the only proof that a charge is right.

### III. Maintainability

- Exported functions and new fields MUST carry a short doc comment stating their contract.
- A business rule MUST live in one place and be named for what it decides.
- Logic that already exists in the module (plan lookup, day counting) MUST be reused.

Rationale: pricing rules change, and a rule written twice gets changed once.

### IV. Money and Date Safety

- Money MUST be integer cents. Rounding MUST happen once, on the final amount.
- A charge MUST NOT be negative; the product does not issue refunds from this module.
- Dates MUST be ISO `YYYY-MM-DD` strings in UTC, and the current date MUST be passed in by the
  caller, never read from the clock.

Rationale: these keep results exact and reproducible.

### V. Simplicity and Compatibility

- New runtime or development dependencies MUST NOT be added without a stated need.
- Changes to exported types MUST be additive unless the feature request demands otherwise.
- Behaviour outside the scope of the request MUST NOT change; defects found there are recorded.

Rationale: small, additive changes are safe to ship and easy to review.

## Technical Constraints

The stack is TypeScript with Vitest. Source lives in `src/`, tests in `tests/`.

## Development Workflow and Quality Gates

Work flows from specification to plan, tasks, implementation, and convergence. A change is done
only when `npm test` and `npm run typecheck` both pass.

## Governance

This constitution takes precedence over other practices in this repository. Amendments are made by
editing this file, recording the change in a Sync Impact Report, and updating the version with
semantic versioning: MAJOR for removed or redefined principles, MINOR for new or materially
expanded ones, PATCH for clarifications. Every plan and review MUST check compliance; a deviation
MUST be justified in the plan's Complexity Tracking table.

**Version**: 1.0.0 | **Ratified**: 2026-12-24 | **Last Amended**: 2026-12-24
