# Documentation index

Proofline's current package version is `0.2.0`. This index separates implementation references from design and future material. A requirement, ADR, or roadmap entry is not a claim that code exists.

## Current implementation

- [README](../README.md): capabilities, golden path, CLI, MCP, CI, product direction, and known limitations.
- [03 — Domain model](03-domain-model.md): current entities, vocabulary, and trust distinctions; future exceptions are marked.
- [04 — Architecture](04-architecture.md): current modules and storage, with future components marked.
- [05 — Task lifecycle](05-lifecycle.md): actual guided and verification flows and current status vocabulary.
- [06 — Verification and reconciliation](06-verification.md): verifier behavior, base selection, claims, and decisions.
- [07 — Evidence model](07-evidence.md): actual log entries, reports, reuse, and receipt paths.
- [08 — Agent integrations](08-adapters.md): current MCP and Claude Code Stop-hook integration; generic adapters are future.
- [09 — Security and trust boundaries](09-security.md): current controls and limitations.
- [10 — Test and conformance strategy](10-conformance.md): current tests and proposed future evaluation.
- [11 — Development and release pipeline](11-development-pipeline.md): actual local commands and GitHub Actions behavior.
- [Receipt format and verification](receipt.md): L0/L1 behavior, offline verification, and zero-config inference.
- [13 — Interdependencies](13-interdependencies.md): current dependency map and future design dependencies.
- [Decomposition](DECOMPOSITION.md): current scope-file-to-signed-contract workflow.
- [Example task contract](../examples/demo-contract/proofline.json) and [change log](../CHANGELOG.md).

## Design and future

These documents retain useful product reasoning but are not implementation status pages:

- [01 — Scope and product brief](01-scope.md): current boundary plus deferred product scope.
- [02 — Requirements](02-requirements.md): original requirement IDs with implementation status annotations.
- [12 — Roadmap](12-roadmap.md): implemented baseline and planned directions, without dates or adoption claims.
- [14 — Metrics and evaluation](14-metrics.md): proposed evaluation framework; no pilot results are reported.
- [Architecture decision records](adr/): accepted design history, with current-vocabulary notes where needed.

## Strategy

These pages set out the company proposition. They link to the capability baseline for status and do not change what the implementation references above describe.

- [Capability baseline](strategy/capability-baseline.md): what is implemented, published, planned or hypothesized, with evidence.
- [Vision](strategy/vision.md): independent assurance across three horizons of autonomous software.
- [Investment thesis](strategy/investment-thesis.md): the case, and what is not yet proven.
- [Product strategy](strategy/product-strategy.md): three stages, commercial milestones and dependencies.
- [Market and competitive landscape](strategy/market-landscape.md): adjacent categories, substitutes and defensibility.
- [Commercial model](strategy/commercial-model.md): buyer, open-source core and pricing hypotheses.
- [Evidence and validation](strategy/evidence-and-validation.md): measured results, demonstrations and the validation programme.

## Current status vocabulary

| Layer | Values | Meaning |
|---|---|---|
| Gate decision | `PASS`, `FAIL`, `BLOCKED` | Overall result printed by `verify` and `gate`. |
| Criterion result | `pass`, `fail`, `flaky`, `error`, `blocked` | Result of an individual verifier. `error` and `blocked` lead to a BLOCKED gate. |
| Derived task status | `not_started`, `in_progress`, `verified`, `failed`, `blocked` | Status reconstructed from local task and gate evidence by `proofline status`. |
| Claim status | `done`, `partial`, `not done`, `blocked` | Agent-authored text to reconcile; never independent evidence. |

PASS requires every mandatory criterion to pass on the identified revision, no forbidden action, an intact evidence chain, all required contract approvals/signatures, and matching submitted claims. FAIL means a mandatory criterion failed or was flaky, a forbidden action was found, or a claim contradicted the evidence. BLOCKED means a required check could not run or a trust/policy prerequisite was unmet.

Early documents used `passed`, `not_run`, `inconclusive`, `partial`, and `unverified` as a proposed general model. Those are not additional current CLI gate decisions.
