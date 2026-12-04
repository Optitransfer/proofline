# 04 — Architecture

This document describes the current implementation first. The earlier adapter/run-coordinator architecture is retained only as future design direction.

The architecture below is the Stage 1 product in the [product strategy](strategy/product-strategy.md): a verification engine that runs next to the code. Later stages (organization policy, managed verification, L2 attestation) are intended to build around this engine rather than replace it; none of them exists.

## Current component view

```mermaid
flowchart TB
    CLI[bin/proofline.mjs] --> GUIDED[Guided setup and approval]
    CLI --> CONTRACT[Contract loader and validator]
    CLI --> ENGINE[Verify, steer, gate, next, status]
    MCP[src/mcp.mjs] --> ENGINE
    GUIDED --> CONTRACT
    GUIDED --> SIGN[Owner approval and signature]
    CONTRACT --> ENGINE
    ENGINE --> CHECKS[Deterministic verifiers]
    ENGINE --> CLAIMS[Claim reconciliation]
    CHECKS --> GIT[Git worktrees, diffs, remotes]
    CHECKS --> SANDBOX[Optional command isolation]
    ENGINE --> EVIDENCE[Hash-chained JSONL evidence]
    ENGINE --> REPORT[JSON and Markdown gate reports]
    RECEIPT[Receipt builder and verifier] --> ENGINE
    RECEIPT --> AGENTKEY[agentkey runtime dependency]
    VAULT[Optional HiveVault HTTP digest] -. explicit --vault only .-> RECEIPT
```

## Implemented modules

| Module | Responsibility |
|---|---|
| `bin/proofline.mjs` | CLI parsing, flag validation, command dispatch, and process exit codes. |
| `src/guided.mjs` | `setup`, plain-title task scaffolding, interactive approval, and bounded `watch`. |
| `src/contract.mjs`, `src/decompose.mjs` | `proofline/1` validation, task graph, scaffolds, weakening detection, merge/coverage, and deterministic proposals. |
| `src/signature.mjs` | Canonical contract hash, owner signing through agentkey, and verification against `guard/owner.pub`. |
| `src/engine.mjs` | Base selection, verify/gate orchestration, corrective instructions, reports, task status, and next/brief. |
| `src/checks.mjs` | The ten verifier implementations and Git/base operations. |
| `src/forbidden.mjs`, `src/claims.mjs` | Base-diff forbidden-action heuristics and report-line reconciliation. |
| `src/evidence.mjs`, `src/cache.mjs` | Hash-chained evidence and opt-in reuse of clean-tree command/metric PASS results. |
| `src/isolate.mjs` | Optional Docker, Podman, or bubblewrap execution for command, red-green, and metric checks. |
| `src/receipt.mjs`, `src/verify-receipt.mjs` | Contract/zero-config receipts, DSSE signing, schema/subject checks, and offline verification. |
| `src/mcp.mjs` | Newline-delimited JSON-RPC MCP server on stdio with eleven tools: `plan_brief`, `contract_propose`, `contract_create`, `task_next`, `evidence_record`, `verify`, `gate`, `report`, `status`, `receipt`, `verify_receipt`. |
| `src/hook-stop.mjs` | Claude Code Stop-hook installation and zero-config receipts for new session commits. |
| `src/vault.mjs` | Explicit optional HiveVault digest and note requests. |

The decision engine does not call a model and does not require HiveVault. The package does require Node.js 22+, Git for repository operations, Bash for configured host commands, and the runtime package `@optitransfer/agentkey` 0.1.1.

## Current storage

`proofline.json` and, once owner signing is armed, `proofline.json.sig` and `guard/owner.pub` are repository files. Runtime state is local and ignored by default:

```text
.proofline/
  config.json                 local approvals configuration
  active                      active task ID
  evidence.jsonl              hash-chained evidence entries
  proposals/                  guided proposals and contract diffs
  reports/
    <TASK>-<timestamp>.json
    <TASK>-<timestamp>.md
    <TASK>-latest.json
    <TASK>-latest.md
  receipts/<head-sha7>.json   default contract receipt
  cache/                      optional reusable PASS pointers
  session                     Claude Code Stop-hook progress
```

There is no `config.yaml`, `runs/` directory, normalized `events.jsonl` store, embedded database, or mandatory hosted control plane.

## Dependency and trust direction

`CLI or MCP -> contract/engine -> checks and claim reconciliation -> evidence and report`

Agent-authored evidence and claims never satisfy a gate by themselves. Owner signatures and approval markers protect contract changes only under their documented local trust assumptions. The optional HiveVault integration attaches a digest to a receipt; it is not current-run test evidence.

## Future design, not implemented

The original design proposed a general run coordinator, normalized agent-event schema, vendor adapter matrix, observer, rich requirement-to-change graph, exception workflow, and portable run directory. Those components do not exist as described. Current integrations are the MCP tool boundary, Git hooks, and the Claude Code Stop hook.

The root composite GitHub Action (`action.yml`) runs the same CLI as a pull-request check and is published on GitHub Marketplace; see the [distribution ledger](distribution/channels.md). A hosted GitHub App with managed runners, key management, retention/export, and GitHub billing is **PLANNED**, not implemented or production-ready. No stable release, customers, or adoption is claimed.
