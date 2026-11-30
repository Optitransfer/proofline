# Receipt

Proofline has two receipt paths. `proofline receipt <TASK>` runs the task's contract checks and writes a signed, contract-bound DSSE envelope. Calling `proofline receipt` without a task keeps the earlier zero-config inference path used by the Claude Code Stop hook.

## Contract receipt

```sh
proofline receipt TASK-1 [--base <sha>] [--role claude-code] [--out receipt.json]
```

The command reruns the task through Proofline's verifier with fresh results. `--base` is optional when `proofline next` pinned the task's base; in a fresh clone, pass the original base explicitly. A receipt is bound to the current committed `HEAD` and its Git tree. Contract-mode receipts require a clean worktree so the subject names the exact revision that was checked.

The output file defaults to `.proofline/receipts/<head-sha7>.json`. `.proofline/` is ignored by default. Use `--out` to choose a different destination.

### Trust levels

- **L0 — unsigned:** no role was configured, the role key could not be loaded, the base is unavailable, or the worktree is dirty. The envelope is not authenticated. The reason is written to stderr, and the command preserves the verifier's exit code.
- **L1 — agent-signed:** the task evidence is in a DSSE envelope signed by the configured `agentkey` role. Set `--role <role>` or `PROOFLINE_AGENT_ROLE`; keep the private key in the agentkey home, never in the repository or receipt.
- **L2 — CI-verified:** reserved for a future CI attestation flow. Contract-mode receipts from this command do not claim L2.

The statement predicate type is `https://proofline.dev/receipt/v1` and is validated against `schema/receipt-v1.json`. It includes the producer and task contract hash; base and head commit/tree identifiers; changed tests and red-on-base/green-on-head attempts; suite and metric results; scope and forbidden-check results; claim reconciliation; agent role and key id; repository visibility; timestamps; heuristic limitations; and optional memory evidence.

The in-toto subject digest binds `gitCommit` and `gitTree` to `predicate.head`. Public repository subjects include the sanitized remote URL and commit. Private repository subjects use the commit reference alone; the repository URL is kept in the predicate. Repository visibility defaults to private. Set `PROOFLINE_REPOSITORY_VISIBILITY=public` only for a repository that is public.

### What a receipt does not claim

A valid signature proves that the named role signed the recorded bytes. It does not prove the role's key was uncompromised, that acceptance criteria were complete, that a test was sufficient, or that arbitrary software is correct or safe. A receipt records what Proofline ran, the revision and base it used, and the results it observed. `grep`, `wiring`, and the forbidden-pattern scan remain heuristics; they are one layer, not a boundary.

## Offline verification

`verify-receipt` checks the DSSE signature offline against PEM files in `--keys` or `$AGENTKEY_HOME/keys`, named `<keyid>.pem`.

```sh
proofline verify-receipt .proofline/receipts/<head-sha7>.json --keys trusted-keys
proofline verify-receipt receipt.json --keys trusted-keys --recompute --base <base-sha>
```

Exit 0 means the envelope verifies; exit 1 means the signature/schema/subject differs; exit 2 means the key is unknown or the receipt is unsigned/unverifiable; exit 3 means usage or a missing required argument. `--sigstore` is the only path that loads the optional Sigstore verifier.

If the current commit differs but its tree matches the receipt subject, base-relative fields such as red-on-base and scope are reported unverified unless `--recompute` reruns them against the receipt's exact base. A different subject tree does not verify as the same receipt.

The MCP tools `receipt` and `verify_receipt` return the same JSON as the CLI. Without a `task` argument, the MCP receipt tool uses the zero-config path.

## Zero-config receipt

Without `<TASK>`, `receipt` infers suites from the manifest at the base revision. A changed suite command is reported, and the base command is what runs.

| Manifest | Command |
| --- | --- |
| package.json `scripts.test` | that script, else `vitest run` or `jest` when that dev dependency is present |
| Cargo.toml | `cargo test` |
| pyproject.toml `[tool.pytest]` or pytest.ini | `pytest` |
| go.mod | `go test ./...` |
| build.gradle, `*.sln` | no default command, status blocked |

Changed tests are paths under `test/` or `tests/`, or names matching `*_test.*`, `*.test.*`, `*.spec.*` or `test_*.py`. Nothing inferable yields an L0 receipt and exit 2. A missing or unusable toolchain is blocked, not passed.

## Optional HiveVault note

When the local daemon answers `GET /v1/state/digest` within 2 seconds, `--vault` attaches a digest and writes a receipt note. No answer leaves the receipt unchanged. `HIVEVAULT_TOKEN` is used only for the request and is never placed in the receipt.

For an L1 receipt the note carries `memory.vault_digest` and `memory.frontier`. A CI/L2 receipt carries only `memory_commitment`, a sha256 commitment over the vault id, digest, and frontier. The Stop hook writes one zero-config receipt for a session that created commits and stays quiet when the same range was already receipted. `proofline connect claude-code` adds the Stop hook after existing hooks in the Claude Code settings file.

The contract weakening check remains alongside the owner signature. Once `guard/owner.pub` is pinned, a missing, altered, or wrongly signed contract is refused. Heuristic checks are labeled and never substitute for a domain-specific acceptance oracle.
