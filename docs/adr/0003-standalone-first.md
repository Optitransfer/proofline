# ADR-0003: Standalone-first, context connectors optional

- Status: Accepted
- Date: 2026-10-14

## Context

HiveVault can provide persistent project context, but coupling Proofline to it would blur the difference between remembered claims and current evidence and make local use depend on another service.

## Decision

Core contract, verification, evidence, and report paths work locally without HiveVault. Any connector is optional and non-authoritative for current-run gates.

## Current implementation notes

The current package requires Node.js 22+ and `@optitransfer/agentkey` 0.1.1 at runtime; standalone does not mean zero dependencies. `hivevault` is a development dependency, while receipt integration talks to a daemon only when `--vault` is explicitly requested. An unavailable daemon leaves the receipt unchanged. Remote Git checks, package installation, and explicitly requested integrations can still require network access.

Current contract receipts are L0 unsigned or L1 agent-signed. L2 independent CI attestation and any hosted key/context service are future work.

## Consequences

- Local verification remains possible without a context daemon.
- A Vault digest is receipt metadata, not task-test evidence.
- Future hosted or context integrations must not become mandatory for the free Apache-2.0 CLI.

## Revisit when

A proposed integration would make network context authoritative for a gate or required for standalone operation.
