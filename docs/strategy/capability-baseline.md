# Capability baseline

This page states what Proofline is today, what has been published, and what is only planned or hypothesized. The other strategy pages link here instead of restating status. If this page and another document disagree, the evidence column decides, and the disagreement is a documentation bug. The [evidence and validation package](evidence-and-validation.md) records what has been measured.

| Status | Meaning |
|---|---|
| Implemented | Code and tests exist in this repository. |
| Published | Available through a public channel; the [distribution ledger](../distribution/channels.md) records the evidence. |
| Submitted | Sent to a third-party directory; not yet accepted or listed. |
| Planned | A stated direction with no implementation. |
| Hypothesis | A claim about users or the market that has not been tested. |

## Product capabilities

| Capability | Status | Evidence |
|---|---|---|
| `proofline/1` JSON contracts: tasks, phases, dependencies, owners, scope rules and stop rules | Implemented | `src/contract.mjs`; `test/contract.test.mjs`, `test/contract_lint.test.mjs` |
| Ten verifier types: `command`, `test_red_green`, `test_exists`, `metric`, `grep`, `wiring`, `scope`, `docs`, `pushed`, `file_exists` | Implemented | `src/checks.mjs`; `test/verify.test.mjs`, `test/verifier_fail_closed.test.mjs` |
| Independent `verify` and `gate` decisions (PASS, FAIL, BLOCKED) with a corrective instruction for each failing criterion | Implemented | `src/engine.mjs`; `test/verify.test.mjs`, `test/steer.test.mjs` |
| Claim reconciliation: the agent's report line is checked against the results Proofline measured itself | Implemented | `src/claims.mjs`; `test/claims.test.mjs`, `test/claims_crit.test.mjs` |
| Owner-approved, owner-signed contracts; a pinned owner key in `guard/owner.pub` | Implemented | `src/signature.mjs`; `test/contract_sig.test.mjs`, `test/owner.test.mjs`, `test/trust_boundary.test.mjs` |
| Planning by the owner or by the agent, and a handoff that waits for the owner's signature | Implemented | `src/guided.mjs`; `test/plan_human.test.mjs`, `test/plan_agent.test.mjs`, `test/handoff.test.mjs` |
| Forbidden-change scan (skipped tests, raised timeouts, removed assertions, hook bypasses); a heuristic layer | Implemented | `src/forbidden.mjs`; `test/forbidden.test.mjs`, `test/evasions.test.mjs` |
| Pre-commit and pre-push hooks that gate the commit being pushed | Implemented | `src/index.mjs`; `test/hooks.test.mjs`, `test/hook_push_sha.test.mjs`, `test/hook_approval.test.mjs` |
| Hash-chained local evidence log, JSON and Markdown gate reports | Implemented | `src/evidence.mjs`; `test/evidence.test.mjs`, `test/evidence_concurrent.test.mjs` |
| L0 (unsigned) and L1 (agent-signed) receipts with offline verification | Implemented | `src/receipt.mjs`, `src/verify-receipt.mjs`; `test/receipt.test.mjs`, `test/verify_receipt_offline.test.mjs`; [receipt guide](../receipt.md) |
| MCP stdio server with eleven tools | Implemented | `src/mcp.mjs`; `test/integration.test.mjs`, `test/mcp_receipt.test.mjs` |
| Claude Code Stop-hook integration with zero-config receipts | Implemented | `src/hook-stop.mjs`; `test/hook_stop.test.mjs`, `test/zeroconf.test.mjs` |
| Optional isolated execution in Docker, Podman or bubblewrap | Implemented | `src/isolate.mjs`; `test/isolated.test.mjs` |
| Root composite GitHub Action that gates a pull request on a task | Implemented | `action.yml`, `src/action.mjs`; `test/github_action.test.mjs`; the `consumer-smoke` job in `.github/workflows/proofline.yml` |
| This repository gates itself in CI | Implemented | `.github/workflows/proofline.yml` runs `gate --ci` on every pull request |
| Reproducible demonstrations: a red-then-green task, and five false completion claims caught | Implemented | `npm run demo` (`examples/demo/demo.mjs`); `node examples/demo/catch.mjs` |

## Distribution

| Channel | Status | Evidence |
|---|---|---|
| npm package `@optitransfer/proofline` | Published | [Distribution ledger](../distribution/channels.md): version, date and registry shasum for `0.2.0` and `0.2.1`; the owner's attestation of `0.2.1` is pending |
| GitHub Marketplace: Proofline Acceptance Gate | Published | [Distribution ledger](../distribution/channels.md); owner-signed attestation in `docs/distribution/owner-attestation.dsse.json` |
| Official MCP Registry | Planned | Metadata prepared in `server.json`; not submitted (ledger) |
| awesome-actions directory | Submitted | Ledger: pull request #1071, awaiting review |
| Emerging AI Agents list | Published | Ledger: listed in `EMERGING.md` after pull request #298 was merged |
| Hosted GitHub App | Planned | Ledger; [roadmap](../12-roadmap.md) |

## Planned, not implemented

| Capability | Status | Evidence |
|---|---|---|
| L2 receipts: independent CI attestation | Planned | [09 — Security](../09-security.md); [receipt guide](../receipt.md) |
| Automatic secret redaction of captured output | Planned | [09 — Security](../09-security.md), planned controls |
| A general command policy or allowlist | Planned | [09 — Security](../09-security.md), planned controls |
| A general agent-event adapter framework and observer | Planned | [08 — Agent integrations](../08-adapters.md) |
| Hosted offering: managed runners, key custody, retention and export, GitHub billing | Planned | [12 — Roadmap](../12-roadmap.md) |
| A pull-request check validated with design partners | Planned | Contract task `PL-SEED-02` in `proofline.json`; not started |
| The next patch release | Planned | Contract task `PL-REL-021` in `proofline.json` |

## Market and commercial statements

| Statement | Status | How it is tested |
|---|---|---|
| GitHub-first software teams that use coding agents carry a material human validation burden on agent-authored pull requests | Hypothesis | Contract task `PL-SEED-01`: consented interviews; not yet run |
| Those teams will pay for independent verification | Hypothesis | Contract task `PL-SEED-03`: paid pilots with pre-registered measures; not yet run |
| Proofline lowers the human time needed to validate an agent-authored pull request | Hypothesis | [14 — Metrics](../14-metrics.md) defines the measures; no pilot results exist |
| Independent assurance becomes more necessary as agents take on more of the delivery work | Hypothesis | Argued in the strategy pages; not yet supported by customer evidence |

No customers, revenue, paid pilots, design partners, or production deployments outside this repository are recorded. No usage or adoption figures are claimed.

## Known limitations

These are current limitations of the implemented product, not gaps in the documentation. [09 — Security](../09-security.md) and the [README](../../README.md#known-limitations) give the full list.

- Contract commands run through Bash with the user's permissions. There is no general command allowlist, and captured output is not automatically secret-redacted.
- Proofline shares a machine with the agent. Local evidence is tamper-evident, not tamper-proof; CODEOWNERS, branch protection and independent CI give the stronger boundary.
- Scope, forbidden-change, grep and wiring checks are heuristics: one layer of defense, never the boundary.
- Verification is only as strong as the contract's criteria. Proofline does not prove that criteria are complete or that software is correct.
- L1 is a local agent signature, not an independent attestation. L2 is not implemented.
- In CI, pull-request code tests itself; that is not an independent security boundary.
