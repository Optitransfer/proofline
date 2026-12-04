# Commercial model

This page sets out how an open-source product could become an infrastructure business. Nothing here is a price list, a revenue figure or a customer claim: every pricing statement is a hypothesis, and each names the contract task that tests it. The [capability baseline](capability-baseline.md) records what exists; the [product strategy](product-strategy.md) describes the stages.

## Buyer

- **User:** a developer or team lead who runs coding agents in a GitHub repository. Stage 1 serves this user for free.
- **Economic buyer (hypothesis):** the engineering leader accountable for agent adoption, such as a head of engineering, platform or developer experience.
- **Co-approvers (hypothesis):** security and compliance, who need evidence of what agents changed and why each change was accepted.

The purchasing rationale, also a hypothesis, has four parts:

- **Reviewer time.** Less human time to validate each agent-authored pull request.
- **Risk.** Fewer accepted changes that miss a requirement or quietly weaken tests.
- **Audit.** Retained, exportable evidence that each accepted change met criteria agreed in advance.
- **Independence.** An acceptance decision that does not come from the vendor whose agent did the work.

## Open-source core

The CLI, the MCP server and the root Action are, and are intended to remain, free under Apache-2.0. The core is open for three reasons:

- **Adoption.** Developers can install it in minutes, with no account, and through channels they already use (npm and GitHub Marketplace).
- **Trust.** Anyone can inspect how a decision is reached. An assurance layer whose logic cannot be read is a harder sell.
- **Local-first deployment.** The engine runs next to the code, so the customer keeps its source, execution authority and evidence custody. This is a deployment advantage, not a limitation: no code has to leave the customer's environment.

The intent is that a paid offering adds organization-level capabilities around the core rather than locking parts of it away, and that contracts and receipts stay usable without it.

## Possible enterprise offering

This is the planned Stage 2. None of it exists today.

- Organization-wide assurance policy and administration.
- Managed verification through the planned hosted GitHub App and its runners.
- Independent CI attestation (L2) and managed key custody.
- Evidence retention and audit export.
- Approval and exception management for changes of scope or authority.

## Deployment model

| Model | Status |
|---|---|
| Local-first: in the developer's repository and the team's own CI | Implemented |
| Managed: hosted runners behind a GitHub App | Planned |
| Self-hosted organizational deployment for regulated environments | Hypothesis |

## Pricing hypotheses

| Hypothesis | Why it might hold | What would disprove it |
|---|---|---|
| H1. Free for individuals and open-source projects; paid for organizations. | Developers adopt first; organizations pay for policy, retention and administration. | Organizations get enough value from the free core alone. |
| H2. Price on verified work (gated pull requests or verification volume), not on seats. | Agent work reduces the number of people involved in each change, so seat counts track value poorly; the volume of accepted agent changes tracks it better. | Buyers insist on seat-based budgets, or volume pricing proves unpredictable for them. |
| H3. Evidence retention and audit export can be priced as a separate tier. | Security and compliance hold their own budgets and need retained evidence. | Audit needs are met by existing CI logs and code-host records. |
| H4. Managed verification can be priced on usage, with a margin over runner cost. | Teams that do not want to run verification themselves pay for convenience. | Teams prefer to run the free core in their own CI. |
| H5. Buyers will pay for independence, separately from their agent platform. | The worker should not grade its own work, especially for audit. | Buyers accept the agent platform's own verification as sufficient. |

Paid GitHub App plans also depend on GitHub's listing requirements: an organization-owned app with a verified publisher and at least 100 installations, as the [distribution ledger](../distribution/channels.md) notes.

## How each hypothesis is tested

- **`PL-SEED-01`, consented interviews:** who the buyer and budget owner are, the purchase path, current validation time and current alternatives. This tests the buyer profile, the purchasing rationale and H5.
- **`PL-SEED-02`, design partners:** whether the pull-request check fits real merge workflows. This tests that the product the paid tiers build on is one teams adopt.
- **`PL-SEED-03`, paid pilots:** two paid commitments with a price and start date, and pre-registered measures of validation time, false blocks, false PASS results and CI latency. This tests H1 to H4 and the price metric. Verification volume recorded during the pilots tests the value metric in H2.

The decision rule is simple: if the pilots do not produce paid commitments, Stage 2 is not built as planned, and the buyer and pricing hypotheses are revisited. Interview counts, pilot approvals, commitments and prices are attested by the owner, not produced by an agent or its tests.

## What this page does not claim

There are no prices, no revenue, no customers and no sales pipeline. The only commercial facts are that the open-source core is free and published; everything else on this page is to be tested.
