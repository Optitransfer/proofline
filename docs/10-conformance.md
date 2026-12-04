# 10 — Test and conformance strategy

## Current test command

The repository uses Node.js 22 and the built-in test runner:

```bash
npm test
# equivalent:
node --test test/*.test.mjs
```

Tests use temporary repositories and local fixtures; no live AI provider is required. The current suite covers contract validation/scaffolding/merge/decomposition, task selection and owner lanes, base handling, verifiers, claims, evidence integrity and concurrency, Git hooks, guided setup/approval/watch, MCP, isolation, receipts and offline verification, optional Vault linking, CLI flag contracts, and known static-evasion cases.

CI does not run a separate adapter-contract, secret-redaction, property-testing, usability, or release-provenance suite. Do not infer those layers from this strategy document.

## Current negative behavior

| Case | Required current result |
|---|---|
| Agent claims done while independent checks fail or evidence is missing | FAIL; claim mismatch is reported. |
| Mandatory command fails, times out, or fails then passes | FAIL or `flaky` criterion, never PASS. |
| Tool, base, setup, metric output, or required runtime cannot run | `error` criterion and BLOCKED gate. |
| Metric runs above configured load per CPU | `blocked` criterion and BLOCKED gate; no measured pass. |
| Changed path falls outside task scope | FAIL. |
| Base test setup/test cannot establish red-green | `error` and BLOCKED, not a vacuous red-green pass. |
| Contract bytes change without required marker/signature | BLOCKED at verification; pre-commit refuses the change. |
| Armed owner signature is missing or invalid | BLOCKED before contract commands execute. |
| Evidence entry is edited, deleted, or reordered | Chain verification fails and gate is BLOCKED. |
| Fresh clone has no usable base and default base gives an empty diff | BLOCKED with corrective `--base` guidance. |
| Existing pre-commit/pre-push hook fails | Its refusal stands; Proofline does not replace it. |
| `next --owner a` is requested | No task owned only by `b` is returned. |
| Clean-tree reusable result becomes dirty, old, changed, or has a broken evidence link | Check runs again; FAIL/flaky/error/blocked results are not cached. |
| `--isolated` lacks a supported image/runtime/probe | Sandboxed criteria are BLOCKED. |
| Contract receipt lacks a usable role, base, or clean tree | Unsigned L0 is written with a reason; verifier exit code is preserved. |
| Unsigned L0 is passed to offline verification | Exit 2; authenticity is not established. |
| Receipt declares L2 or predicate signer differs from verified key | Exit 1. |
| MCP receipt receives `out` | Rejected; no caller-selected file is written. |
| Zero-config inference finds no base/suite or no runnable toolchain | L0 and exit 2; unavailable tools are not passes. |

The expected gate vocabulary is PASS/FAIL/BLOCKED. Derived `verified` task status is used only after a PASS gate; `partial` and `unverified` are not alternative current gate results.

## Regression and review expectations

For a behavior change, add a focused fixture that fails before the fix and passes after it. Preserve exact base/head revisions in integration fixtures and test both affirmative and negative paths. Security-sensitive changes should cover command execution, path handling, signer identity, repository drift, output paths, and unavailable prerequisites.

Static-heuristic tests do not prove coverage against computed dynamic imports, environment-dependent tests, edited benchmark logic, configuration-based timeout changes, renamed tests, snapshot weakening, command wrappers, network-dependent passes, pre-generated caches, or checks that read the contract. These are recorded coverage limitations, not solved conformance cases.

## Future conformance and evaluation

General normalized event fixtures, adapter conformance, redaction metadata, rich waiver states, automated retry-loop enforcement, and controlled usability/pilot studies remain future. [14 — Metrics](14-metrics.md) proposes evaluation labels and measurements but reports no completed pilot.

## Release evidence

For each release, record the exact revision and package version, passing required checks, and known limitations. Version `0.2.0` is published; the [distribution ledger](distribution/channels.md) records each channel with its evidence. CI success alone does not establish a publication, a hosted service, customer adoption, or an L2 CI attestation.

The [evidence and validation package](strategy/evidence-and-validation.md) separates what has been measured from what is demonstrated, backed by tests, or hypothesized, and states what each demonstration does and does not prove.
