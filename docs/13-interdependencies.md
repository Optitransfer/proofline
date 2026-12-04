# 13 — Interdependencies

## Current implementation dependency map

```mermaid
flowchart TD
    CONTRACT[proofline/1 contract] --> ENGINE[Engine: next, verify, gate, status]
    SIG[Owner signature and approval marker] --> ENGINE
    ENGINE --> GIT[Git base, diff, worktree, remote]
    ENGINE --> CHECKS[Ten verifier implementations]
    CHECKS --> RUNNER[Bash command runner]
    CHECKS --> ISOLATE[Optional Docker, Podman, bubblewrap]
    ENGINE --> CLAIMS[Claim reconciliation]
    ENGINE --> LEDGER[.proofline/evidence.jsonl]
    LEDGER --> CACHE[Optional command/metric PASS reuse]
    ENGINE --> REPORT[JSON and Markdown reports]
    ENGINE --> RECEIPT[Contract receipt builder]
    RECEIPT --> AGENTKEY[@optitransfer/agentkey 0.1.1]
    RECEIPT --> VERIFY[Offline receipt verification]
    VAULT[Optional HiveVault daemon] -. explicit --vault .-> RECEIPT
    MCP[MCP stdio server] --> ENGINE
    STOP[Claude Code Stop hook] --> RECEIPT
    CI[GitHub Actions self-gate] --> ENGINE
    CI --> REPORT
```

## External requirements

| Dependency | Current role |
|---|---|
| Node.js 22+ | CLI, MCP, verification, evidence, and receipt runtime. |
| `@optitransfer/agentkey` 0.1.1 | Runtime signing dependency and `agentkey` executable used by guided setup/owner signing. |
| Git | Base/head resolution, diffs, worktrees, hooks, and remote push checks. |
| Bash | Host execution of configured verifier commands. |
| npm development dependencies | `agentkey` and `hivevault` support repository development/tests; the runtime dependency is declared separately in `package.json`. |
| Docker, Podman, or bubblewrap | Optional, only for `--isolated`; absence blocks requested sandboxed checks. |
| HiveVault daemon | Optional, only for explicit `--vault` receipt digest/note operations; absence leaves the receipt unchanged. |
| GitHub Actions | Repository self-gate on `main` pushes and pull requests; not required for local CLI use. |

There is no required model provider, hosted Proofline API, embedded database, or general agent SDK. There is also no zero-runtime-dependency guarantee.

## Current critical path

`approved and signed contract -> usable base -> independent checks -> evidence/report -> pushed revision and claim reconciliation`

Optional components must not silently turn missing evidence into PASS. Owner signature, base resolution, evidence integrity, and requested isolation are fail-closed prerequisites where applicable.

## Boundary with planned infrastructure

Everything in the dependency map above belongs to Stage 1 in the [product strategy](strategy/product-strategy.md). Stage 2 services, such as hosted runners, key custody and evidence retention, would add the new dependencies described below; none of them exists today.

## Future design dependencies

The original dependency register included normalized event schemas, a general run state machine, a vendor adapter, rich requirement traceability, structured command policy, and pilot instrumentation. Those are design candidates, not current modules. Current evidence reports can support evaluation, but human labels and aggregate pilot metrics require separate tooling.

The root composite GitHub Action is published (see the [distribution ledger](distribution/channels.md)); it runs the same CLI and adds no service dependency. A hosted GitHub App with managed runners, key management, retention/export, and GitHub billing is **PLANNED** and would introduce new service dependencies; none of those hosted dependencies exists in the current implementation. No production service or customer adoption is claimed.

Any future context connector must remain optional and non-authoritative: historical context cannot satisfy current-run checks, and local core verification must continue without the connector.
