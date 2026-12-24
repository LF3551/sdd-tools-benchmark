<!--
Sync Impact Report
Version change: unfilled template → 1.0.0
Modified principles: none (first adoption)
Added principles: I. Code Quality; II. Testing Is Required; III. Maintainability;
  IV. Money and Date Correctness; V. Simplicity and Compatibility
Added sections: Technical Constraints; Development Workflow and Quality Gates; Governance
Removed sections: none
Follow-up TODOs: none
-->

# Billing Service Constitution

## Core Principles

### I. Code Quality

- Code MUST compile under TypeScript strict mode without errors, `any`, or suppression comments.
- Exported functions MUST have explicit parameter and return types and a short doc comment.
- Functions MUST NOT mutate their arguments; they return new values.
- Invalid input MUST be rejected with an `Error` whose message names the problem and the value.

Rationale: billing mistakes are found by customers, so the code has to be easy to read and hard to
misuse.

### II. Testing Is Required

- Every behaviour change MUST be covered by Vitest tests in `tests/`.
- Tests for new behaviour MUST be written before the implementation and be seen to fail.
- Each rejection path and each boundary (first day, last day, zero charge) MUST have a test.
- Money assertions MUST state exact cent values, never ranges or "greater than zero".

Rationale: exact expected values catch rounding and off-by-one errors that loose checks let through.

### III. Maintainability

- A business rule MUST live in one place; duplicated validation or lookups are factored out.
- Names MUST describe the business meaning (for example, a change that waits for renewal).
- Comments MUST explain why a rule exists, not restate what the line does.
- Existing public signatures MUST stay compatible unless a specification says otherwise.

Rationale: pricing rules change often, and each rule must be changeable in a single edit.

### IV. Money and Date Correctness

- All money MUST be integer cents; rounding MUST happen once, on the final amount.
- All dates MUST be ISO `YYYY-MM-DD` strings in UTC; the current date is passed in by the caller.
- A plan change MUST NOT produce a negative charge or silently discard time the customer paid for.

Rationale: deterministic inputs and integer money make every charge reproducible.

### V. Simplicity and Compatibility

- New runtime or development dependencies MUST NOT be added without a stated need in the plan.
- Code MUST NOT add behaviour, options, or abstractions that no requirement asks for.

Rationale: a small module stays reviewable.

## Technical Constraints

The stack is TypeScript and Vitest. The module is a pure library: no storage, network, or clock
access. Payment collection is the caller's responsibility.

## Development Workflow and Quality Gates

Work follows specify, plan, tasks, implement, converge. `npm test` and `npm run typecheck` MUST
pass before the work is considered finished. Decisions taken without an available reviewer MUST be
recorded as assumptions in the specification and in `RUNLOG.md`.

## Governance

This constitution supersedes other practices in this project. Amendments are made by editing this
file, stating the reason, and updating the version: MAJOR for removing or redefining a principle,
MINOR for adding a principle or materially expanding one, PATCH for wording. Every plan and review
MUST check compliance; any violation MUST be justified in the plan's Complexity Tracking table.

**Version**: 1.0.0 | **Ratified**: 2026-12-24 | **Last Amended**: 2026-12-24
