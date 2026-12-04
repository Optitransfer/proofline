# 01 — Scope and product brief

## Problem

AI agents can report plausible completion while omitting requirements, changing unrelated files, skipping checks, weakening tests, or overstating evidence. The implementing agent's report is a claim, not an independent delivery decision.

## Current product

**Proofline is a local-first independent verification and delivery gate for coding-agent work.** The current `0.2.0` release provides a Node.js 22 CLI and MCP stdio server that:

1. Loads a `proofline/1` JSON contract with tasks, scope, acceptance criteria, phases, dependencies, and optional owners.
2. Guides owner setup, proposal approval, and owner signing, then hands out an unblocked task with a pinned base.
3. Reruns configured checks, examines the base-relative Git diff, and reconciles submitted claims.
4. Returns PASS, FAIL, or BLOCKED with corrective instructions and JSON/Markdown reports.
5. Appends hash-chained local evidence and can produce L0/L1 revision-bound receipts.
6. Integrates with Git hooks, MCP, a Claude Code Stop hook, the repository's own GitHub Actions self-gate, and a root composite GitHub Action that consumer repositories run as a pull-request check.

The runtime includes `@optitransfer/agentkey` 0.1.1. HiveVault is optional and used only when receipt Vault integration is explicitly requested. No hosted Proofline service is required for local checks, although package installation, remote Git operations, and explicitly requested integrations can use the network.

The npm package and the root Action are published. The [distribution ledger](distribution/channels.md) records each channel, its evidence, and its date.

This product is Stage 1 of a wider proposition, independent assurance for autonomous software; the [product strategy](strategy/product-strategy.md) describes the later stages. They are directions, not part of the current scope.

## Current boundaries

- The repository owner controls contract approval and signing; the implementing agent does not approve its own rule changes.
- Proofline evaluates the configured oracle. It does not prove that criteria are complete, tests are sufficient, commands are safe, or arbitrary software is correct.
- Commands in a contract are executable policy and run with the user's permissions unless optional isolation is requested. There is no universal command allowlist or automatic secret redaction.
- Local evidence is tamper-evident, not immune to a same-user agent. Branch protection, CODEOWNERS, and independent CI are needed for stronger enforcement.
- L0 receipts are unsigned, L1 receipts are agentkey-signed, and L2 independent CI attestation is future work.
- The current generic agent boundary is MCP. A normalized vendor-event/observer framework is not implemented.

## Explicitly deferred or future

- General multi-agent orchestration, a dashboard, a broad adapter matrix, and universal policy packs.
- Automatic approval of deployment, financial actions, or other irreversible changes.
- Rich waiver/exception workflows and automated corrective-loop detection.
- A hosted GitHub App with managed runners, key management, retention/export controls, and GitHub billing, which is **PLANNED** and does not currently exist.

The hosted direction is not production-ready and has no claimed customers or adoption. The local CLI and the root Action are intended to remain free under Apache-2.0.

## Evaluation question

The useful evaluation is whether real workflows catch omissions and false completion claims without unacceptable false blocks, latency, or review burden. [14 — Metrics](14-metrics.md) defines a proposed framework; it does not report completed pilot results.
