# Compatibility

## Runtime and installation

- Proofline `0.2.0` supports Node.js 22 and newer on systems with Bash and Git.
- The production runtime dependency is `@optitransfer/agentkey` 0.1.1. `hivevault` 0.3.3 is an optional development/test dependency, not a requirement for the core CLI.
- Install from npm with `npm install --save-dev @optitransfer/proofline @optitransfer/agentkey`.
- GitHub Action consumers pin an immutable full commit SHA. Do not substitute a moving branch or npm dist-tag.

## CLI and task contract

The `proofline/1` task contract, verifier names, CLI subcommands, exit statuses, and `.proofline/` evidence/report layout are public compatibility surfaces. `0` means PASS, `1` means FAIL, `2` means BLOCKED, and `3` means usage error. Additive task fields and verifier types require a deliberate minor-version decision; changing their meaning requires a major-version decision.

## Receipt predicate

`https://proofline.dev/receipt/v1` identifies the receipt predicate schema. Within v1, additive optional fields are compatible; removing fields, changing field types or changing trust-level meanings requires a new predicate URL. L0 is unsigned, L1 is agent-signed, and L2 is reserved for a separately implemented independent attestation flow.

## Deprecation policy

Document any deprecated command, field, or integration in `CHANGELOG.md` and `docs/releases.md`, including the replacement and the first version where removal is proposed. Keep older DSSE receipts verifiable against their original schema and subject binding whenever the verifier supports that version.
