# ADR-0001: Product boundary and independence

- Status: Accepted design decision; current implementation notes below
- Date: 2026-10-14

## Context

Agent frameworks expose hooks and lifecycle events. A thin hook wrapper would not answer whether requested work was completed and independently verified.

## Decision

Build the product around an accepted task contract, evidence, independent verification, reconciliation, and a delivery decision. Hooks and integrations are replaceable boundaries. HiveVault is optional and cannot satisfy current-run verification.

## Current implementation notes

The current implementation realizes this boundary through `proofline/1` contracts, deterministic CLI/MCP verification, Git hooks, a hash-chained JSONL evidence log, JSON/Markdown reports, and L0/L1 receipts. The package runs on Node.js 22+ and has a runtime dependency on `@optitransfer/agentkey` 0.1.1.

The generalized vendor adapter, normalized event stream, observer, and run coordinator described in early architecture material are future design. Current agent integrations are MCP and the Claude Code Stop hook. Evidence export is file-based; there is no general replayable run bundle.

## Consequences

Positive:

- The decision engine is not tied to a model provider or hosted context service.
- Agent claims remain separate from independently rerun checks.
- Local reports and receipts can be inspected without a hosted Proofline service.

Trade-offs:

- Verification quality is limited by contract quality and available oracles.
- A same-machine agent remains inside many local trust boundaries; independent CI and repository protections are still needed.
- Generic adapter portability and rich exception workflows remain future work.

## Revisit when

A host integration requires lifecycle facts the current CLI/MCP/Git-hook model cannot represent, or independent CI attestation changes the receipt trust boundary.
