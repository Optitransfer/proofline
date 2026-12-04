# Readiness audit

This is the final check of the commercial positioning work, contract tasks `PL-COM-01` to `PL-COM-08`. It covers the README, `SECURITY.md`, `CONTRIBUTING.md`, the numbered docs, the GitHub integration guide and the strategy pages, as they stand on the branch that merges into `main` at `489ca5a`. Each was reread against the [capability baseline](capability-baseline.md), the [distribution ledger](../distribution/channels.md) and the code. If `main` moves before the merge, the checks below are rerun on `main` afterwards.

The assessment at the end is qualitative. It is a view of how ready the repository is for investor and partner conversations, not an investor valuation.

## Checks run

| Check | Result |
|---|---|
| No document calls the root Action planned or unpublished, against the ledger | Pass |
| No document calls `0.2.0` a prerelease or a release candidate | Pass |
| MCP tool count in the docs matches the server's live `tools/list` (eleven) | Pass |
| `SECURITY.md` controls and limitations match [09 — Security](../09-security.md) | Pass, by reread |
| Every file path cited in the strategy pages exists | Pass |
| Each test cited as evidence covers the claim (test titles read) | Pass, after two citations were narrowed |
| Every relative link in the README, policies and docs resolves | Pass |
| No marketing superlatives in the README, policies or docs | Pass |
| Strategy pages reread for statements the evidence does not support | Three corrected (below) |
| Full test suite on the final tree, Node.js 22 with Docker running | 234 of 234 pass |
| `npm run demo` and `node examples/demo/catch.mjs` | FAIL then PASS; five false claims caught |
| Trial merge with the open pull request #64 | Merges cleanly |

Third-party market reports were considered but are not cited, because they could not be opened and checked during this work. The strategy pages rely on first-party evidence only.

## Found and corrected

In the earlier tasks:

1. Nine documents called the root Action planned or unpublished, contradicting the ledger and the README.
2. `docs/01-scope.md`, `docs/10-conformance.md` and `docs/releases.md` called `0.2.0` a prerelease or a release candidate after it was published.
3. The architecture page said the MCP server has nine tools; it serves eleven.
4. `SECURITY.md` listed design priorities, such as default secret redaction and a command policy, in a way that read as current behavior.

In this audit:

5. `docs/02-requirements.md` still called the version a prerelease; it now says pre-1.0.
6. `docs/11-development-pipeline.md` described the self-gate workflow as "not a published reusable GitHub Action", which read as if no Action were published; it now names the published root Action.
7. Three statements in the strategy pages went beyond the evidence: an installation "in minutes" (not measured), adoption as "a development dependency" (the local install has two), and the MCP Registry submission described as a contract task (it is the open step of the release checklist).
8. Cross-links were added between the strategy pages written before the pages they refer to existed.

## Remaining risks

- **Security hardening.** Contract commands run with the user's permissions; there is no general command allowlist and no automatic secret redaction; L2 attestation is not implemented; local evidence is tamper-evident, not tamper-proof. Enterprise buyers will ask about each of these.
- **No customer validation.** Contract tasks `PL-SEED-01` to `PL-SEED-03` have not started. There are no customers, revenue, paid pilots or design partners.
- **Commercial model unvalidated.** The buyer, the price metric and willingness to pay are hypotheses until the pilots report.
- **No external market evidence.** Market size and third-party data have not been assembled.
- **The moat is a hypothesis.** The open-source core can be reproduced, and code hosts, CI platforms and agent vendors could add similar checks.
- **Process.** The `PL-COM` tasks were checked with Proofline's own verifier code, but their contract has not been owner-signed, so `proofline gate` has not run on them. Signing proposal `2e98ea48db2814d8ce86e570dabc377cbc1431f51f97bb4a4cc42521897e110b` and gating each task after the merge closes this gap.
- **Version statements.** This work added no new version statements; the next patch release (`PL-REL-021`) must still update the existing ones.
- **Descriptions outside the repository.** The npm description changes only with the next publish, and the GitHub repository description and topics are set in the repository settings, where they should match the README's opening.

## Readiness

| Dimension | Assessment |
|---|---|
| Technical substance | Strong early-stage foundation: implemented, tested and published |
| Problem relevance | Argued clearly; not yet measured with customers |
| Category clarity | Stated on the README's first screen and in the strategy pages |
| Documentation consistency | Reconciled: status claims agree with the ledger and the code |
| Differentiation | Articulated; the moat is a hypothesis |
| Distribution | npm and GitHub Marketplace published; listed in the Emerging AI Agents list; one directory submission awaiting review |
| Security maturity | Limitations documented honestly; hardening needed before enterprise use |
| Customer validation | Not demonstrated |
| Commercial model | Defined as testable hypotheses; unvalidated |
| External market evidence | Not assembled |

The repository now supports a conversation that starts from a working, published product and a clearly bounded larger thesis, with an explicit list of what is unproven. It does not yet contain customer or commercial evidence; contract tasks `PL-SEED-01` to `PL-SEED-03` are the path to it.

## Rerunning these checks

Every check above that can be automated is a criterion in [`docs/scopes/commercial-positioning.scope.json`](../scopes/commercial-positioning.scope.json). Once the owner signs the contract, `proofline gate PL-COM-01` through `proofline gate PL-COM-09` rerun them on `main`.
