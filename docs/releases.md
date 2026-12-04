# Releases

## 0.2.0

Released from tag `v0.2.0` (commit `073d7f6`). The owner published it to npm and GitHub Marketplace on 2026-12-01; the [distribution ledger](distribution/channels.md) records the evidence for each channel and the owner-signed attestation. The checklist below is the record of how it was released; step 7, the official MCP Registry, is not yet done.

Included:

- Contract-mode receipts with unsigned L0 and agent-signed L1 behavior, offline verification, subject binding, and drift protection.
- Fail-closed verifier, owner-signature, scope/rename, and pre-push behavior.
- Serialized evidence writes, atomic latest reports, and clean production installation.
- A reusable composite GitHub Action with sanitized summaries, immutable third-party action pins, and a live consumer-smoke job.
- MCP Registry metadata in `server.json` and the matching `mcpName` in `package.json`.

Required publication checks:

1. `npm test` passes on the release commit.
2. `npm ci --ignore-scripts` and the packed-tarball first-run test pass.
3. The GitHub `gate` and `consumer-smoke` jobs pass on the release pull request.
4. The owner creates and verifies the `v0.2.0` tag and GitHub release.
5. The owner publishes `@optitransfer/proofline@0.2.0` to npm and records registry evidence.
6. The owner accepts the Marketplace Developer Agreement, confirms 2FA, and publishes the Action listing.
7. After the npm package is public, the owner publishes `server.json` to the official MCP Registry and records the result.

Known limits:

- No L2 independent attestation is implemented.
- PR-code self-tests are not an independent security boundary.
- The hosted GitHub App, managed billing, production SLA, customer adoption, and revenue remain future work.
- The social preview image is an asset, not evidence of Marketplace publication or adoption.

Actual release URLs and statuses are recorded in `distribution/channels.md` only after publication.
