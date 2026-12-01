# ADR-0002: Evidence-based delivery states

- Status: Accepted design decision; original vocabulary superseded for the current CLI
- Date: 2026-10-14

## Context

Agent completion messages and process exit codes are insufficient to establish that all requirements were met. Failed, flaky, missing, stale, or unrunnable evidence must not be confused with passing evidence.

## Decision

Gate delivery on independently evaluated evidence and explicit decisions rather than agent narration. Preserve failures in appended history and require policy/trust prerequisites to fail closed.

## Current vocabulary

The original proposal used check states `passed`, `failed`, `skipped`, `not_run`, `inconclusive`, `stale`, `waived` and terminal states `verified`, `partial`, `blocked`, `unverified`. The implementation currently exposes a smaller, different vocabulary:

- Gate decisions: `PASS`, `FAIL`, `BLOCKED`.
- Criterion results: `pass`, `fail`, `flaky`, `error`, `blocked`.
- Derived task statuses: `not_started`, `in_progress`, `verified`, `failed`, `blocked`.

`verified` in `proofline status` means the derived task gate is PASS. It is not a product-level production-readiness claim. Rich waivers and `partial`/`unverified` terminal delivery states are not implemented.

## Consequences

- Reports distinguish a failed check, a flaky command, and a check that could not run.
- Missing tools, unusable bases, invalid signatures, unapproved contract changes, and broken evidence chains block rather than silently pass.
- Human approval markers and owner signatures control contract changes but do not create a general waiver/exception system.
- Early requirements and lifecycle documents must be read with this vocabulary correction.

## Revisit when

An implemented exception model or additional gate outcome is introduced with code, regression tests, and updated current-facing documentation.
