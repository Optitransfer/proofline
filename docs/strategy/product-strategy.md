# Product strategy

This page describes how the current product could grow into a commercial infrastructure business, in three stages that match the [roadmap](../12-roadmap.md). Stage 1 is the product that exists. Stages 2 and 3 are directions, not current capabilities. The [capability baseline](capability-baseline.md) records the status of each item.

## Stage 1: independent verification of coding-agent work (current)

**What it is.** A local-first CLI and MCP server, owner-signed task contracts, Git hooks that gate commits and pushes, a root GitHub Action for pull-request checks, a hash-chained evidence log, and L0/L1 receipts. Any agent can use it through the CLI or MCP; Claude Code has a ready integration.

**Who it serves.** Developers and small teams who already use coding agents in GitHub repositories and need to know whether an agent's "done" is true.

**Commercial purpose.** Developer adoption through free Apache-2.0 distribution (npm and GitHub Marketplace), real-world use, and the evidence needed to validate the customer profile. Stage 1 is not expected to produce revenue.

**Work that completes Stage 1:** the next patch release (contract task `PL-REL-021`), submission of the prepared MCP Registry metadata (the open step of the [0.2.0 release checklist](../releases.md)), customer-profile interviews (`PL-SEED-01`) and a pull-request check validated with design partners (`PL-SEED-02`).

## Stage 2: enterprise assurance for autonomous software delivery (planned)

**What it would be.** Assurance an organization can rely on across many repositories, teams and agents:

- organization-wide assurance policies and administration;
- managed verification environments, starting with the planned hosted GitHub App;
- independent CI attestation (L2) and managed key custody;
- evidence retention and audit export;
- human approval and exception management when scope or authority changes.

**Who would buy it.** Engineering leaders accountable for agent adoption (heads of engineering, platform or developer experience), with security and compliance as co-approvers. This buyer profile is a hypothesis that `PL-SEED-01` tests.

**Commercial purpose.** Paid organizational deployments and recurring revenue. Stage 2 is built only after Stage 1 milestones show demand.

## Stage 3: assurance across continuously evolving systems (direction)

**What it would be.** Assurance for multi-agent workflows, including agents that delegate to and accept work from other agents; continuous verification of changes agents make after deployment; evidence of policy and authority; and portable assurance records that carry the owner's terms, the checks and the evidence across platforms and organizations.

**Commercial purpose.** To become infrastructure used across several agent ecosystems rather than inside one. Proofline would verify and record; it would not orchestrate agents.

## Today and the directions, side by side

| Area | Stage 1 (implemented) | Stage 2 (planned) | Stage 3 (direction) |
|---|---|---|---|
| Authority | An owner-signed contract per repository | Organization-wide policy, delegated authority, exception approvals | Authority evidence that crosses organizations |
| Verification | CLI, hooks and the root Action rerun the checks | Managed verification runners | Continuous verification after deployment |
| Evidence | Hash-chained local log; L0 and L1 receipts | L2 attestation, retention, audit export | Portable assurance records |
| Agents | Any agent through CLI or MCP; Claude Code integration | Many agents per organization under the same contracts | Agent-to-agent delegation with independent acceptance |

## Commercial milestones

Each stage is entered on evidence, not on a date. The targets below come from the contract's validation tasks and are pre-registered hypotheses until measured.

1. **Customer profile validated** (`PL-SEED-01`): 15 consented interviews across at least 10 organizations, with observed facts kept apart from hypotheses.
2. **Pull-request check fits real workflows** (`PL-SEED-02`): confirmation from two design partners in the validated profile, attested by the owner.
3. **Willingness to pay** (`PL-SEED-03`): two paid pilot commitments with a price and start date, at least 20 percent lower median validation time per agent-authored pull request, a false-block rate below 5 percent, zero false PASS results on seeded negatives, and under two minutes of added CI latency per pull request.
4. **Stage 2 entry:** only after milestone 3. Paid GitHub App plans also require an organization-owned app with a verified publisher and at least 100 installations, as the [distribution ledger](../distribution/channels.md) notes.
5. **Stage 3 entry:** several organizations running Stage 2, with evidence that their assurance records are used outside the team that produced them.

## Dependencies

- **Stage 2 depends on Stage 1 validation** (`PL-SEED-01` to `PL-SEED-03`). Without measured demand and willingness to pay, the hosted offering is not built.
- **Stage 2 depends on security hardening** that enterprise buyers will expect: a command policy, secret redaction, L2 attestation and managed key custody. All are planned controls in [09 — Security](../09-security.md), not current ones.
- **The hosted GitHub App depends on GitHub's listing requirements** for paid plans.
- **Stage 3 depends on agent neutrality** (a general adapter framework, planned in [08 — Agent integrations](../08-adapters.md)) and on a contract and evidence format that others can verify independently.
- **Every stage keeps the owner rule** that no reliability or enterprise claim is made without a gated task behind it.
