# 12 — Roadmap

This is direction, not a release schedule or evidence of adoption. Current package version: `0.2.0`.

The roadmap has three stages. Stage 1 is the current product. Stages 2 and 3 are directions, not current capabilities. The [product strategy](strategy/product-strategy.md) gives the commercial reasoning and the milestones that gate each stage; the [capability baseline](strategy/capability-baseline.md) records the status of every item.

## Stage 1: independent verification of coding-agent work (current)

### Implemented baseline

The repository currently contains:

- a Node.js 22 CLI and MCP stdio server;
- JSON task contracts, phase/dependency/owner-aware task selection, and ten deterministic verifiers;
- guided setup/task/approval, owner-signed contracts, approval markers, and Git hooks;
- base-relative scope and red-green checks, forbidden-action heuristics, corrective instructions, and claim reconciliation;
- hash-chained evidence, JSON/Markdown reports, optional clean-tree result reuse, and optional command isolation;
- L0/L1 contract receipts, zero-config receipt inference, offline verification, and optional HiveVault digest attachment;
- a root composite GitHub Action for consumer pull-request checks;
- a repository self-gate workflow that uploads gate reports.

These are implemented capabilities, not a claim of stable release or production readiness. The current runtime dependency is `@optitransfer/agentkey` 0.1.1; the package is not zero-dependency.

### Next: hardening, distribution and validation

- Continue fail-closed verifier, clean-install, trust-boundary, and guided-path regression coverage.
- Keep documentation, CLI flags, reports, receipt behavior, and known limitations aligned with the code.
- Keep the published root Action (Proofline Acceptance Gate) and the npm package current with each release, with explicit base/head results and safe fork behavior.
- Submit the prepared `server.json` metadata to the official MCP Registry.
- Validate the initial customer profile and the pull-request check with design partners (contract tasks `PL-SEED-01` and `PL-SEED-02`).

The root Action is published on GitHub Marketplace and the CLI on npm; the [distribution ledger](distribution/channels.md) records both. No consumer adoption is claimed by this document.

## Stage 2: enterprise assurance for autonomous software delivery (planned)

Stage 2 would let an organization rely on Proofline across many repositories, teams and agents. It starts only after the Stage 1 validation milestones in the [product strategy](strategy/product-strategy.md) are met.

### PLANNED: hosted GitHub App

A possible hosted offering would combine:

- a GitHub App integration;
- managed verification runners;
- key management;
- configurable evidence retention and export;
- GitHub billing.

This service does **not** currently exist, is **not production-ready**, and has no claimed customers. Its design must preserve the distinction between local agent signatures and independently established CI/service identity. Current L2 is reserved for future CI attestation, not evidence that this hosted direction has shipped.

### Other Stage 2 directions

- Organization-wide assurance policies and administration.
- Independently attested CI receipts (L2) and managed key custody.
- Secret-redaction controls and stronger execution policy beyond the current explicit contract commands and optional isolation.
- Rich requirement traceability, explicit exception/waiver records, and automated repeated-finding detection.
- Additional evidence export/replay tooling for audit.

The local CLI and the root Action are intended to remain free under Apache-2.0.

## Stage 3: assurance across continuously evolving systems (direction)

Stage 3 is a long-term direction with no design or implementation yet:

- General normalized agent-event adapters beyond MCP and the Claude Code Stop hook.
- Independent acceptance of work that agents delegate to other agents.
- Continuous verification of changes agents make after deployment.
- Portable assurance records that carry the owner's terms, the checks and the evidence across platforms and organizations.
- Optional context integrations that cannot satisfy current-run evidence gates.

Proofline verifies and records; it does not plan to orchestrate agents. Dashboards, broad multi-agent orchestration, universal domain packs, and a general hosted control plane remain deferred unless concrete evidence justifies them.

## Evaluation gate

Future go/no-go decisions should use measured useful catches, false blocks, latency, and review burden. [14 — Metrics](14-metrics.md) is a proposed evaluation framework, not a report of completed pilots or adoption. Moving from one stage to the next depends on the measured milestones in the product strategy, not on this document.
