# Distribution channel ledger

This ledger records actual distribution status, not publication intent or adoption. A channel is listed only when the evidence column identifies it; an available package or discussion is not a directory listing, customer, revenue, production-SLA, or adoption claim.

| Channel | Status | Evidence | Date |
|---|---|---|---|
| [GitHub Marketplace: Proofline Acceptance Gate](https://github.com/marketplace/actions/proofline-acceptance-gate) | **Published.** | Release `v0.2.0` (commit `073d7f6eed6bdebe5659795d005e5ff1f357ba23`) published to the Marketplace under Code review and Continuous integration. Owner-signed attestation: `docs/distribution/owner-attestation.dsse.json`. | 2026-12-01 |
| [npm](https://www.npmjs.com/package/@optitransfer/proofline) | **Published: `0.2.1`, dist-tag `latest`; `0.2.0` before it.** | `0.2.1` was published on the owner's instruction at 2026-12-04T08:31:28Z from the prepared release commit (tree `7dd652009bea9cc232f6408bcb553e390d249371`); registry shasum `27820023aa88368e91cd9ffecf82ee49f364b7dd` matches that tree packed. That commit is not yet on GitHub or tagged, and the owner's attestation of the release (contract task `PL-REL-021`) is pending. `0.2.0` was published by the owner from a clean checkout of tag `v0.2.0`; registry shasum `35e120f8040b8e277cd1b4839082186cc838fd36` matches the packed tag. Published 2026-12-01T11:34:14Z. | 2026-12-04 |
| [Official MCP Registry](https://github.com/modelcontextprotocol/registry) | **Metadata prepared; not submitted or listed.** | `server.json` and `package.json#mcpName` identify `io.github.optitransfer/proofline` at `0.2.0`. npm publication and registry authentication must precede submission. | 2026-12-01 |
| [awesome-actions](https://github.com/sdras/awesome-actions) | **Submitted; awaiting review.** | [PR #1071](https://github.com/sdras/awesome-actions/pull/1071) adds Proofline Acceptance Gate. Submission is not acceptance or listing. | 2026-12-01 |
| [Emerging AI Agents](https://github.com/NipunaRanasinghe/awesome-ai-agents/blob/main/EMERGING.md) | **Listed.** | [PR #298](https://github.com/NipunaRanasinghe/awesome-ai-agents/pull/298) was merged by the list's maintainer; Proofline appears in `EMERGING.md` under Evaluation, dated 2026-12. The list keeps newer projects there until they meet its adoption bar. A listing is not adoption. | 2026-12-04 |
| [awesome-nodejs](https://github.com/sindresorhus/awesome-nodejs) | **Not submitted; not listed.** | Its [contribution guidelines](https://github.com/sindresorhus/awesome-nodejs/blob/main/contributing.md) require a repository more than 30 days old with at least 100 stars. No threshold evidence or submission pull request is recorded here. | 2026-12-01 |
| [GitHub Discussions #50](https://github.com/Optitransfer/proofline/discussions/50) | **Ideas discussion opened; not a directory listing.** | The maintainer opened “What should the first Proofline GitHub check prove for you?” to collect design feedback. | 2026-11-30 |
| [Hosted GitHub App](https://docs.github.com/en/apps/github-marketplace) | **Planned; not implemented, submitted, or published.** | GitHub's [listing requirements](https://docs.github.com/en/apps/github-marketplace/creating-apps-for-github-marketplace/requirements-for-listing-an-app) say paid GitHub App plans require an organization-owned app with a verified publisher and at least 100 installations. No hosted app or paid plan is claimed. | 2026-12-01 |
| [x402](https://github.com/coinbase/x402) | **Not applicable.** | This distribution has no x402 payment endpoint or payment-protocol integration, so there is no x402 listing or submission to record. | 2026-12-01 |

## GitHub Marketplace owner checklist

Completed by the owner on 2026-12-01 and attested in `docs/distribution/owner-attestation.dsse.json` (DSSE, verified against `guard/owner.pub`):

- [x] The GitHub Marketplace Developer Agreement v2.4 was accepted for Optitransfer, on the owner's instruction in the owner's own signed-in session.
- [x] The publication was confirmed with the owner's two-factor authentication (GitHub passkey; npm phone approval).
- [x] The stable Action release `v0.2.0` is tagged at the immutable commit `073d7f6eed6bdebe5659795d005e5ff1f357ba23`.
- [x] The Marketplace listing is published and its URL and date are recorded above.

The attestation is the owner's signature; an agent key cannot produce it.
