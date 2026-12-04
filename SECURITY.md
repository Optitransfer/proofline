# Security Policy

## Status

Proofline runs the commands in a contract you control. It makes no network calls of its own beyond Git operations against your configured remote (the `pushed` check reads the remote branch tip) and integrations you explicitly request. This page separates what is implemented from what is not; [09 — Security and trust boundaries](docs/09-security.md) has the full threat model.

## Reporting

Do not publish credentials, exploit details, or sensitive repository contents in a public issue; report it through GitHub's private vulnerability reporting on this repository (Security tab, Report a vulnerability).

## Implemented controls

- **Claims are input, not evidence.** `verify` and `gate` rerun the contract's checks and reconcile the agent's report line against the results; an agent's report never becomes a PASS on its own.
- **Owner-controlled contracts.** Contract changes need byte-specific approval markers, weakening is detected, and once `guard/owner.pub` is pinned, `next`, `verify`, `gate`, and the hooks refuse a contract whose owner signature is missing or does not match.
- **Fail-closed decisions.** Command timeouts, missing tools, failed metric processes, an unusable base, and unavailable requested isolation become FAIL or BLOCKED, never PASS.
- **Revision binding.** Base and head are recorded, red-green tests replay in a separate worktree, L1 receipts need a clean tree, and a receipt whose snapshot drifts is refused.
- **Git enforcement.** Pre-commit checks for forbidden and weakening changes, and a pre-push gate on the commit being pushed. Existing hooks are preserved and run first.
- **Evidence integrity.** The local evidence log is hash-chained, and reused results must reference intact entries.
- **Receipt identity.** L1 receipts are agentkey-signed and verify offline; the predicate's key ID must match a verified envelope key. Unsigned L0 receipts are marked as unauthenticated, and a self-declared L2 is rejected.
- **Optional isolation.** `--isolated` runs command, red-green, and metric checks in Docker, Podman, or bubblewrap with no network, a fresh HOME, and a read-only repository except declared writable paths.
- **No default telemetry.** Local checks contact no hosted Proofline service; HiveVault requests happen only when requested.

## Known limitations

- Contract commands run through `bash -c` with the user's permissions on the host by default. There is no general command allowlist and no structured-argv-only runner: treat the contract as trusted executable policy.
- Captured output is not automatically secret-redacted. Review evidence and reports before sharing them, and keep secrets out of command output.
- Host commands inherit most of the user's environment. Isolation does not protect host secrets from checks that still run on the host.
- Proofline shares a machine and permissions with the agent. Hash checks detect some tampering with `.proofline/`, the contract, or hooks, but cannot stop complete local replacement. CODEOWNERS, branch protection, protected keys, and independent CI give the stronger boundary.
- `--no-verify` skips local hooks. This repository's CI reruns its gate; other repositories need equivalent CI.
- Forbidden-change scans, grep, and wiring checks are heuristics with documented evasions: one layer, never a boundary.
- PR-code self-tests in CI are not an independent security boundary.
- L1 is a local agent signature, not an independent CI attestation. L2 attestation and managed key custody are not implemented.

## Design principles (not all implemented)

These principles guide the design. Where one is not yet implemented, the limitation above is what applies today.

- Treat agent output, tool output, repository content, and external instructions as untrusted input. *Implemented for agent claims, which are reconciled rather than trusted.*
- Never execute a command merely because an agent suggested it. *Partly implemented: checks run only commands from the owner-approved contract; there is no general command policy.*
- Default to read-only observation and least privilege. *Partly implemented: optional isolation, and a documented consumer workflow that needs only read access to repository contents; host commands run with the user's permissions.*
- Require explicit policy and human approval for destructive, external, privileged, or irreversible actions. *Implemented for contract changes; not a general runtime authorization layer.*
- Redact secrets from evidence by default, retaining hashes and redaction metadata. *Not implemented.*
- Keep evidence integrity separate from evidence truth: a signed or hashed record proves the record's integrity, not that the underlying test was sufficient. *Implemented in how receipts and reports describe themselves.*
- Make audit records append-only, with corrections superseding records rather than erasing history. *Implemented for the local evidence log, which is tamper-evident rather than tamper-proof.*
- Treat adapters as security boundaries and validate their event schemas. *Not implemented: there is no general adapter framework.*
- Prevent path traversal, shell injection, unsafe environment inheritance, and accidental execution of repository-provided scripts without policy approval. *Partly implemented: MCP receipts reject caller-chosen output paths; contract commands are trusted policy and run through Bash.*
