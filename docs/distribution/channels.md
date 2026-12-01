# Distribution channel ledger

This ledger records actual distribution status, not publication intent or adoption. A channel is listed only when the evidence column identifies it; an available package or discussion is not a directory listing, customer, revenue, production-SLA, or adoption claim.

| Channel | Status | Evidence | Date |
|---|---|---|---|
| [GitHub release v0.2.0](https://github.com/Optitransfer/proofline/releases/tag/v0.2.0) | **Release created; Marketplace listing not yet published.** | Tag `v0.2.0` targets commit `073d7f6eed6bdebe5659795d005e5ff1f357ba23`. No Marketplace listing URL or owner publication attestation is recorded. | 2026-12-01 |
| [npm](https://www.npmjs.com/package/@optitransfer/proofline) | **Version 0.2.0 prepared; publication pending owner authentication.** | The package and lockfile are at `0.2.0` and the packed-install test passes. `npm whoami` returned E401 in this session, so no stable npm publication is claimed. | 2026-12-01 |
| [Official MCP Registry](https://github.com/modelcontextprotocol/registry) | **Metadata prepared; not submitted or listed.** | `server.json` and `package.json#mcpName` identify `io.github.optitransfer/proofline` at `0.2.0`. npm publication and registry authentication must precede submission. | 2026-12-01 |
| [awesome-actions](https://github.com/sdras/awesome-actions) | **Submitted; awaiting review.** | [PR #1071](https://github.com/sdras/awesome-actions/pull/1071) adds Proofline Acceptance Gate. Submission is not acceptance or listing. | 2026-12-01 |
| [Emerging AI Agents](https://github.com/NipunaRanasinghe/awesome-ai-agents/blob/main/EMERGING.md) | **Submitted; awaiting review.** | [PR #298](https://github.com/NipunaRanasinghe/awesome-ai-agents/pull/298) adds Proofline under Evaluation. Submission is not acceptance or listing. | 2026-12-01 |
| [awesome-nodejs](https://github.com/sindresorhus/awesome-nodejs) | **Not submitted; not listed.** | Its [contribution guidelines](https://github.com/sindresorhus/awesome-nodejs/blob/main/contributing.md) require a repository more than 30 days old with at least 100 stars. No threshold evidence or submission pull request is recorded here. | 2026-12-01 |
| [GitHub Discussions #50](https://github.com/Optitransfer/proofline/discussions/50) | **Ideas discussion opened; not a directory listing.** | The maintainer opened “What should the first Proofline GitHub check prove for you?” to collect design feedback. | 2026-11-30 |
| [Hosted GitHub App](https://docs.github.com/en/apps/github-marketplace) | **Planned; not implemented, submitted, or published.** | GitHub's [listing requirements](https://docs.github.com/en/apps/github-marketplace/creating-apps-for-github-marketplace/requirements-for-listing-an-app) say paid GitHub App plans require an organization-owned app with a verified publisher and at least 100 installations. No hosted app or paid plan is claimed. | 2026-12-01 |
| [x402](https://github.com/coinbase/x402) | **Not applicable.** | This distribution has no x402 payment endpoint or payment-protocol integration, so there is no x402 listing or submission to record. | 2026-12-01 |

## GitHub Marketplace owner checklist

Marketplace publication requires owner action and evidence. These items are deliberately unchecked:

- [ ] The owner reviews and accepts the GitHub Marketplace Developer Agreement.
- [ ] The owner enables or confirms the required two-factor authentication.
- [ ] A stable Action release is reviewed, tagged, and its immutable commit SHA is recorded for consumers.
- [ ] The owner publishes the Marketplace listing and records its actual URL and publication date above.

An agent cannot accept the agreement, complete the owner's account requirements, or turn this checklist into evidence of publication.
