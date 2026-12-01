# 09 — Security and trust boundaries

## Assets and threat model

Assets include source and Git state, owner/agent keys, environment variables, command output, contracts, evidence, reports, receipts, and the integrity of PASS/FAIL/BLOCKED decisions.

Relevant threats include malicious or mistaken agent actions, prompt injection in repository/tool text, unsafe contract commands, local tampering, skipped hooks, stolen keys, snapshot drift during verification, forged receipt identity, accidental secret capture, and weak acceptance criteria.

## Current trust boundaries

```mermaid
flowchart TB
    A[Agent text and claims] --> RECON[Claim reconciliation: untrusted input]
    R[Repository and contract commands] --> RUN[User-permission Bash or explicit sandbox]
    C[Owner-approved signed contract] --> ENGINE[Verification engine]
    RUN --> ENGINE
    RECON --> ENGINE
    ENGINE --> LOG[Local hash-chained evidence]
    ENGINE --> REPORT[JSON and Markdown report]
    ENGINE --> RCPT[L0 unsigned or L1 agent-signed receipt]
    KEY[agentkey private key] --> RCPT
    CI[Independent repository CI self-gate] --> REPORT
    VAULT[Optional HiveVault daemon] -. explicit digest only .-> RCPT
```

The engine treats claims as input to check, not evidence. Owner signatures and approval markers protect contract changes only when the pinned key and local/repository controls are sound. A signature does not make configured commands or criteria semantically sufficient.

## Implemented controls

- **Contract control:** raw-byte approval markers, canonical owner signatures, weakening detection, and owner-signature enforcement before task verification or contract receipt execution once `guard/owner.pub` exists.
- **Revision binding:** base/head recording, red-green worktrees, clean-tree receipt requirements for L1, and receipt snapshot-drift refusal.
- **Fail-closed execution:** command timeouts, missing tools, failed metric processes, unusable base/setup, and unavailable requested isolation do not become PASS.
- **Git enforcement:** pre-commit forbidden/weakening checks and pre-push gates against the commit being pushed. Existing hooks are preserved and run first.
- **Evidence integrity:** sequence/previous-hash/content-hash verification; reusable results must reference intact evidence entries.
- **Receipt identity:** L1 offline verification requires the predicate agent key ID to match a verified envelope key. Unsigned L0 is unauthenticated, and self-declared L2 is rejected.
- **MCP output constraint:** MCP receipts use the default path and reject caller-selected `out` paths.
- **Optional isolation:** `verify`, `gate`, and `receipt` accept `--isolated`; command, red-green, and metric checks can run without network, with fresh HOME and a read-only repository except declared writable paths.
- **No default telemetry:** HiveVault requests occur only when requested; no hosted Proofline control plane is contacted by local deterministic checks.

## Important limitations

- Contract commands execute via `bash -c` with the user's permissions on the host by default. There is **no general command allowlist** and no structured-argv-only runner. Treat the contract as trusted executable policy.
- Host commands inherit most of the user environment apart from specific Git/test variables removed by the runner. Optional isolation is not a host-secret boundary for checks that remain on the host.
- Captured output is **not automatically secret-redacted**. Evidence and reports should be reviewed before sharing.
- A same-machine agent can modify `.proofline/`, the contract, hooks, or tools. Hash checks detect some edits but cannot stop complete local replacement. Use CODEOWNERS, branch protection, protected keys, and clean CI.
- `--no-verify` can skip local hooks. The repository workflow reruns its own gate, but consumer repositories must configure equivalent independent CI.
- Forbidden scans, grep, and wiring are heuristics and have documented evasions. Isolation changes execution conditions; it does not prove test completeness.
- Metric scripts are trusted code under review. Reused results omit gitignored files, unnamed environment, and external tool state from their cache key; use `--fresh` when relevant.
- L1 is a local agent signature, not an independent CI attestation. L2 and managed key custody are not implemented.
- The current repository workflow is a self-gate, not a hosted security boundary for other repositories.

## Planned controls, not current claims

Future work may add richer command policy, secret redaction, general adapter validation, independent CI attestation, and broader export/replay. A **PLANNED** hosted GitHub App would involve managed runners, key management, retention/export controls, and GitHub billing. It does not exist, is not production-ready, and has no claimed customers. No current document should imply those controls are already available.
