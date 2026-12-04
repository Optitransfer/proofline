# 12 — Roadmap

This is direction, not a release schedule or evidence of adoption. Current package version: `0.2.0`.

## Implemented baseline

The repository currently contains:

- a Node.js 22 CLI and MCP stdio server;
- JSON task contracts, phase/dependency/owner-aware task selection, and ten deterministic verifiers;
- guided setup/task/approval, owner-signed contracts, approval markers, and Git hooks;
- base-relative scope and red-green checks, forbidden-action heuristics, corrective instructions, and claim reconciliation;
- hash-chained evidence, JSON/Markdown reports, optional clean-tree result reuse, and optional command isolation;
- L0/L1 contract receipts, zero-config receipt inference, offline verification, and optional HiveVault digest attachment;
- a repository self-gate workflow that uploads gate reports.

These are implemented capabilities, not a claim of stable release or production readiness. The current runtime dependency is `@optitransfer/agentkey` 0.1.1; the package is not zero-dependency.

## Next direction: hardening and distribution

- Continue fail-closed verifier, clean-install, trust-boundary, and guided-path regression coverage.
- Keep documentation, CLI flags, reports, receipt behavior, and known limitations aligned with the code.
- Keep the published root Action (Proofline Acceptance Gate) and the npm package current with each release, with explicit base/head results and safe fork behavior.

The root Action is published on GitHub Marketplace and the CLI on npm; the [distribution ledger](distribution/channels.md) records both. No consumer adoption is claimed by this document.

## PLANNED: hosted GitHub App

A possible hosted offering would combine:

- a GitHub App integration;
- managed verification runners;
- key management;
- configurable evidence retention and export;
- GitHub billing.

This service does **not** currently exist, is **not production-ready**, and has no claimed customers. Its design must preserve the distinction between local agent signatures and independently established CI/service identity. Current L2 is reserved for future CI attestation, not evidence that this hosted direction has shipped.

The local CLI and reusable Action are intended to remain free under Apache-2.0.

## Longer-term design candidates

- General normalized agent-event adapters beyond MCP and the Claude Code Stop hook.
- Rich requirement traceability, explicit exception/waiver records, and automated repeated-finding detection.
- Additional evidence export/replay tooling and independently attested CI receipts.
- Secret-redaction controls and stronger execution policy beyond the current explicit contract commands and optional isolation.
- Optional context integrations that cannot satisfy current-run evidence gates.

Dashboards, broad multi-agent orchestration, universal domain packs, and a general hosted control plane remain deferred unless concrete evidence justifies them.

## Evaluation gate

Future go/no-go decisions should use measured useful catches, false blocks, latency, and review burden. [14 — Metrics](14-metrics.md) is a proposed evaluation framework, not a report of completed pilots or adoption.
