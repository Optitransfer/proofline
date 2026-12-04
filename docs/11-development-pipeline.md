# 11 — Development and release pipeline

## Current development loop

1. Select a contract task and read its brief.
2. Add a regression test that fails on the base and passes with the change.
3. Implement within the task scope.
4. Run focused tests and `npm test`.
5. Run `proofline verify <TASK>` until PASS, then follow the repository's commit, push, and `gate --claims` loop with hooks enabled.
6. Update documentation and changelog entries to match observed behavior.

Local development requires Node.js 22+. The lockfile-based setup and test commands are:

```bash
npm ci --ignore-scripts
npm test
```

`npm test` runs `node --test test/*.test.mjs`. There is no separate formatter, static-type, adapter-contract, security-scan, provenance, or build stage in the current workflow.

## Actual GitHub Actions behavior

`.github/workflows/proofline.yml` is the only workflow. It runs on pushes to `main` and on all pull requests, with `contents: read` permission.

| Step | Behavior |
|---|---|
| Checkout | `actions/checkout@v4` with full history (`fetch-depth: 0`). |
| Runtime | `actions/setup-node@v4` with Node 22. |
| Git identity | Sets a CI Git identity for gate fixtures. |
| Install | `npm ci --ignore-scripts` from the committed lockfile. |
| Self-gate | `node bin/proofline.mjs gate --ci`, adding `--base ${{ github.event.before }}` for push events. |
| Artifact | Always uploads `.proofline/reports/` as `proofline-report`. |

`--ci` uses the contract's `ci.tasks` list and skips `pushed` criteria. If that list is empty, the command validates the contract instead of running task gates. The previous-tip base prevents a fresh push checkout from passing diff-based checks against an empty diff.

Documentation uploaded as an artifact is not itself software verification. This repository workflow is the self-gate, separate from the published root Action (`action.yml`), and it is not an L2 receipt attestation service.

## Review and release discipline

- Keep `main` coherent and CI-checked; use short-lived branches and pull requests.
- Name the requirement or task and update tests, current-facing docs, and the changelog as appropriate.
- Require explicit review for command execution, evidence integrity, signatures/receipts, gate logic, permissions, and schema changes.
- Do not weaken a mandatory gate without owner approval and a recorded rationale.
- Record the package version, revision, test evidence, and known limitations for each release.

The current package version is `0.2.0`. Record the actual registry and release status in `distribution/channels.md` rather than inferring publication from the version alone. The Apache-2.0 CLI and the root Action are intended to remain free; the ledger records their publication on npm and GitHub Marketplace. A hosted GitHub App with managed runners, key management, retention/export, and GitHub billing is **PLANNED**, not an existing release or production service.
