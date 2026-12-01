# Receipt

Proofline has two receipt paths. `proofline receipt <TASK>` reruns a task contract and writes a revision-bound DSSE envelope, signed at L1 when possible and otherwise unsigned at L0. Calling `proofline receipt` without a task uses zero-config suite inference and returns its JSON result rather than a signed contract envelope.

## Contract receipt

```sh
proofline receipt TASK-1 [--base <sha>] [--role claude-code] [--out receipt.json] [--vault] [--isolated]
```

The command reruns the task with fresh results. `--base` is optional when `proofline next` pinned the base or another supported base source is available; in a fresh clone, pass the original base explicitly. The receipt subject binds the current committed `HEAD` and Git tree. Verification refuses to produce a receipt if the repository HEAD, tree, or worktree changes during the run.

The default output is `.proofline/receipts/<head-sha7>.json`. `.proofline/` is ignored by default. CLI `--out` selects another destination. MCP receipt calls always use the default path and reject an `out` argument.

### Trust levels and unsigned behavior

- **L0 — unsigned:** used when no role is configured, the role key cannot be loaded, the base is unresolved, or the worktree is dirty. The envelope has an empty `signatures` array and is not authenticated. Proofline writes the reason to stderr and in the predicate, still writes the envelope, and preserves the verifier's PASS/FAIL/BLOCKED exit code (`0`/`1`/`2`). A PASS inside an L0 receipt is not proof of authenticity.
- **L1 — agent-signed:** requires a resolved base, clean worktree, and a usable agentkey role selected with `--role <role>` or `PROOFLINE_AGENT_ROLE`. The predicate's agent key ID must match a verified envelope signature during offline verification. Keep private keys in the agentkey home, never in the repository or receipt.
- **L2 — CI-verified:** reserved for a future independent CI attestation flow. The current contract-receipt command does not produce L2, and ordinary DSSE verification rejects a self-declared L2 receipt. The repository's self-gate workflow is not an L2 service.

The statement predicate type is `https://proofline.dev/receipt/v1`, validated against `schema/receipt-v1.json`. It records the producer and task contract hash; base and head commit/tree identifiers; changed tests and red-on-base/green-on-head attempts; suite and metric results; scope and forbidden findings; claim reconciliation; agent role/key ID; repository visibility; timestamps; heuristic coverage limits; and isolation metadata.

The in-toto subject digest binds `gitCommit` and `gitTree` to `predicate.head`. Public subjects include a sanitized remote URL and commit. Private subjects use the commit alone. Visibility defaults to private; set `PROOFLINE_REPOSITORY_VISIBILITY=public` only for a public repository.

### Isolation

`--isolated` forwards to task verification for `command`, `test_red_green`, and `metric` checks. It requires the supported pinned `env.image` and an available Docker, Podman, or bubblewrap runtime. Missing isolation prerequisites block those checks. Other verifiers and receipt assembly still run on the host. The receipt records `isolation.ran`, `isolation.isolated`, and `env_digest` when available.

### What a receipt does not claim

A valid L1 signature proves that the named key signed the recorded bytes. It does not prove that the key was uncompromised, the acceptance criteria were complete, a test was sufficient, or arbitrary software is correct or safe. `grep`, `wiring`, and forbidden-pattern checks remain heuristics. L0 provides no signature authenticity, and L2 is not implemented.

## Offline verification

`verify-receipt` checks DSSE signatures offline against PEM files in `--keys` or `$AGENTKEY_HOME/keys`, named `<keyid>.pem`:

```sh
proofline verify-receipt .proofline/receipts/<head-sha7>.json --keys trusted-keys
proofline verify-receipt receipt.json --keys trusted-keys --recompute --base <base-sha>
```

- Exit `0`: signature, schema, and subject checks verify.
- Exit `1`: bad signature, schema/subject mismatch, self-declared L2, signer-key mismatch, or recomputation difference.
- Exit `2`: unknown key, unsigned/unverifiable L0 receipt, or another unresolved verification prerequisite.
- Exit `3`: usage error, including `--recompute` without `--base`.

If the current commit differs but its tree matches, base-relative red-on-base and scope fields remain unverified unless `--recompute` reruns them against the receipt's exact base. A different tree does not verify as the same receipt. `--sigstore` lazily attempts the optional Sigstore path; it is not required for ordinary offline agentkey verification and does not currently produce a confirmed offline Sigstore verification.

The MCP tools `receipt` and `verify_receipt` return the same JSON shapes as their CLI counterparts. Without `task`, MCP `receipt` uses zero-config inference.

## Zero-config receipt

Without `<TASK>`, `receipt --base <sha>` infers suites from the manifest at the base revision. A changed suite command is reported, and the base command is what runs.

| Manifest | Command |
| --- | --- |
| `package.json` `scripts.test` | That script, otherwise `vitest run` or `jest` when the corresponding dev dependency is present. |
| `Cargo.toml` | `cargo test` |
| `pyproject.toml` `[tool.pytest]` or `pytest.ini` | `pytest` |
| `go.mod` | `go test ./...` |
| `build.gradle`, `*.sln` | No default command; status blocked. |

Changed tests are paths under `test/` or `tests/`, or names matching `*_test.*`, `*.test.*`, `*.spec.*`, or `test_*.py`. No base, nothing inferable, or no runnable suite yields L0 and exit `2`. A missing or unusable toolchain is blocked, not passed. Otherwise the zero-config JSON reports L1 with exit `0` or `1` based on inferred suite results; this legacy L1 label is not a DSSE agent signature.

## Optional HiveVault note

With `--vault`, Proofline attempts `GET /v1/state/digest` on the configured HiveVault daemon (default `http://127.0.0.1:7788`) with a two-second timeout. A successful L1 receipt carries `memory.vault_digest` and `memory.frontier`; no answer leaves the receipt unchanged. `HIVEVAULT_TOKEN` is used for the request and is not placed in the receipt. The note is written under `work/receipts/` through the daemon when available.

The L2 commitment branch in the vault helper is future-facing; no current contract-receipt path creates an L2/CI receipt.

`proofline connect claude-code` adds a Stop hook after existing hooks. For new session commits, that hook invokes zero-config receipt inference and stays quiet when the same HEAD was already processed. Contract weakening and owner-signature checks remain separate: once `guard/owner.pub` is pinned, a missing, altered, or wrongly signed contract is refused before contract receipt verification.
