# 06 — Verification and reconciliation

## Current verification flow

For each selected task, Proofline:

1. Loads and validates the contract and enforces an armed owner signature before executing checks.
2. Resolves the base revision and computes the base-relative changed-file set.
3. Resolves optional isolation and any eligible reusable PASS results.
4. Runs each non-skipped criterion verifier and records `pass`, `fail`, `flaky`, `error`, or `blocked`.
5. Runs the forbidden-action scan and contract-weakening/approval checks.
6. Verifies the local evidence hash chain.
7. Reconciles any submitted report lines with commits, tests, measured values, push state, and decision.
8. Returns PASS, FAIL, or BLOCKED with a corrective instruction. CLI `verify` and `gate` write JSON/Markdown reports and append gate evidence.

`--ci` selects `ci.tasks` and skips `pushed` criteria. `--all` selects every contract task. `--fresh` disables eligible result reuse for that run.

## Verifiers

| Type | Pass condition and limits |
|---|---|
| `command` | Expected exit code plus optional `max_skipped`/`min_tests` and no cancelled tests. Node TAP/spec/dot output supplies counts and failing names where recognized. Timeouts never pass; fail-then-pass is `flaky`. |
| `test_red_green` | Test exists, fails on the base in a temporary worktree, and passes now; an optional test name must appear. Base setup/test timeouts or failures needed to establish the replay are `error`, hence BLOCKED. |
| `test_exists` | Declared file and optional test name exist. |
| `metric` | Bench exits successfully and its JSON value meets `op value` and any baseline regression limit. Missing/failed output is `error`; excessive load can be `blocked`. |
| `grep` | Regex is present/absent as configured. Leading `(?i)`, `(?s)`, and `(?m)` flags are supported. Static heuristic. |
| `wiring` | Symbol use is reachable through static imports from the configured entry. Computed dynamic imports and dependency injection are not followed. |
| `scope` | Every changed path, including relevant rename handling, matches the task allowlist. |
| `docs` | Generator exits successfully and leaves no diff in declared paths. |
| `pushed` | Tree is clean and HEAD is at or beneath the configured remote branch tip. Remote lookup failure is `error`. |
| `file_exists` | Declared path exists. |

## Base selection

First match wins:

1. `--base <rev>`;
2. the task's `base`;
3. the latest local `proofline next` start pin;
4. a valid `Proofline-Base: <sha>` HEAD trailer;
5. `defaults.base`, else `<defaults.remote>/<defaults.branch>`, defaulting to `origin/main`.

The report names the base and its source. If an unpinned default base is HEAD or ahead of it and diff checks would see no work, the decision is BLOCKED. Use the original task base, not a revision chosen to hide changes.

## Claims and decisions

The report format is:

```text
TASK-ID | done/partial/not done/blocked | <commit> | <test names> | <metric=value vs target> | <what is missing>
```

A `done` claim requires a PASS gate and supporting commit/test/metric evidence appropriate to the contract. `crit:<criterion-id>` can name an eligible passing `command`, `metric`, `test_red_green`, or `docs` criterion. Unsupported commits, nonexistent tests, stale push state, missing measurements, numbers outside the accepted tolerance, and deferral wording are rejected.

| Condition | Decision |
|---|---|
| All mandatory criteria pass, no forbidden action, approved contract, intact chain, no blocker, matching claims | `PASS` |
| Mandatory `fail`/`flaky`, forbidden finding, or submitted claim mismatch, with no blocker taking precedence | `FAIL` |
| Criterion `error`/`blocked`, invalid/unapproved/unsigned contract, unusable base, or broken evidence chain | `BLOCKED` |

Advisory criteria (`mandatory: false`) are reported but do not themselves fail the gate. Corrective text includes the configured cycle budget, but no automated retry controller or independent model reviewer runs.

## Optional result reuse

With `defaults.reuse_results: true`, only a clean-tree `command` or `metric` PASS can be stored and reused on the same HEAD. The key includes the verifier, HEAD, Node version, named environment variables, and relevant metric baseline/tolerance. `reuse_max_age_h` defaults to 24. The evidence chain and cache entry hash must remain intact. FAIL, flaky, blocked, and error results are not reused. All other verifier types and global checks run every time; `--fresh` forces reruns.

## Future verification design

General requirement-to-change graphs, finding dispositions, human waivers, model-assisted challenge steps, and the older `partial`/`unverified` decision matrix are design proposals, not current behavior. Current assurance comes only from the configured deterministic checks and documented heuristics.
