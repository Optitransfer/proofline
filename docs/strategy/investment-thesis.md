# Investment thesis

Proofline is building independent assurance infrastructure for autonomous software. Its first product verifies coding-agent work against owner-signed contracts. This page sets out the case for the company and, just as plainly, what is not yet proven. For what exists today, see the [capability baseline](capability-baseline.md); the long-range picture is in the [vision](vision.md).

## The thesis

As agents take on more of software delivery, the constraint moves from writing code to accepting it. An agent's report that it is done is a claim. Organizations will need an independent function that decides, from evidence and against terms the owner set, whether work can be accepted, and that leaves a record others can check.

That function should not belong to any single agent vendor, because the party doing the work should not grade it. Proofline aims to be that function, starting where the need is most concrete today: changes written by coding agents in Git repositories.

## Why now

- **Coding agents act, not just suggest.** They edit many files, run commands, write their own tests, commit and push. Their own summary is often the first account a reviewer reads.
- **The failure modes are specific and recurring:** work reported but not done, tests that pass without proving the change, skipped or weakened tests, edits outside the task, and code that is built but never called. Proofline's public demonstration, `node examples/demo/catch.mjs`, reproduces five of these and catches each one before accepting the real work.
- **Review capacity does not grow with agent output.** If agents produce changes faster than people can check them, acceptance becomes the bottleneck. This is a hypothesis; measuring it is the purpose of contract task `PL-SEED-01` and the [metrics framework](../14-metrics.md).
- **Delegation between agents has started.** Once agents review and merge other agents' work, an acceptance step outside the agents is the only place where someone independent decides what counted as done.

## The problem autonomy creates

Agent-written changes usually leave three gaps:

1. **Authority.** What was the agent asked and allowed to do? Usually this lives only in a prompt.
2. **Verification.** Did it do it? Usually the evidence is the agent's own tests and its own summary.
3. **Evidence.** Can anyone check the decision later? Usually there are chat logs and a CI status, neither tied to agreed acceptance criteria.

Neighboring tools answer different questions. CI reports whether the configured pipeline passed; tests report whether tests pass; agent evaluations measure how capable an agent is in general; observability records what happened. None of them, by default, decides whether a specific delivery met terms its owner approved in advance. The [market and competitive landscape](market-landscape.md) compares each category in detail.

## The initial wedge

The entry point is coding-agent verification in Git repositories:

- **The pain is daily** for teams that already use coding agents.
- **The inputs already exist.** Revisions, tests and CI are in place; Proofline adds the contract and the independent decision without moving code or execution anywhere.
- **Adoption is light:** two development dependencies locally, or one workflow step with the root Action. Both are free under Apache-2.0.
- **Distribution is in place.** The npm package and the GitHub Marketplace Action are published, as the [distribution ledger](../distribution/channels.md) records.

## Expansion path

Each step below is a direction, not a current capability; the [product strategy](product-strategy.md) sets out the stages, milestones and dependencies:

- **From one repository to an organization:** shared assurance policy, managed verification, evidence retention, audit export and administration.
- **From one agent to many:** one contract and evidence model across agents, models and tools, including agents that delegate to other agents.
- **From delivery to operation:** continuous verification of changes that agents make after deployment.

## Differentiation

- **Independence.** Proofline neither writes the code nor calls a model. Its decisions come from rerunning the owner's checks.
- **Owner authority.** Contracts are approved and signed by the owner. An agent can propose tasks; it cannot approve or sign them.
- **Claims are reconciled, not trusted.** The agent's report line is compared with Proofline's own measurements, and a mismatch is rejected.
- **Evidence bound to revisions,** with receipts that verify offline (L0 unsigned and L1 signed today).
- **Agent-neutral by design.** Any agent can use the CLI or the MCP server; Claude Code has a ready integration. A general adapter framework is planned, not built.
- **Local-first deployment.** The engine runs next to the code, so customers keep their source, execution authority and evidence custody.

A durable competitive moat is not established. The defensibility hypothesis is that a portable assurance contract, evidence provenance, interoperability across agents and an accumulated assurance history become more valuable as more workflows depend on them. Signed receipts alone are not a moat.

## Business model in outline

The open-source core stays free. The revenue hypotheses are paid organizational assurance (managed verification, policy, evidence retention and audit, administration) and pricing tied to verified work or verification volume rather than seats, because agent work reduces the number of people involved in each change. All of these are hypotheses to test, not a price list; the [commercial model](commercial-model.md) states how each is tested.

## What is not yet proven

The [evidence and validation package](evidence-and-validation.md) separates what has been measured from what is only hypothesized.

- **Demand.** No customer interviews have been run yet (`PL-SEED-01`). There are no customers, no revenue and no paid pilots.
- **Willingness to pay** is untested (`PL-SEED-03`).
- **Effect size.** There is no measurement yet of reduced validation time or fewer missed criteria on real teams.
- **Adoption.** The packages are published, but no usage or adoption figures are claimed.
- **Security maturity.** Contract commands run with the user's permissions, there is no general command allowlist or automatic secret redaction, and independent L2 attestation is not implemented.
- **Category formation.** Whether independent assurance becomes its own budget line, or is absorbed into CI, code review or agent platforms, is an open question.
- **Horizons 2 and 3** are directions, not products.
- **Market evidence.** This page uses no third-party market statistics; external market evidence has not been assembled.

## Sources

This page relies only on first-party evidence in this repository:

- [Capability baseline](capability-baseline.md): what is implemented, published, planned or hypothesized, with evidence for each.
- [Distribution ledger](../distribution/channels.md): publication status for each channel.
- [14 — Metrics and evaluation](../14-metrics.md): the measures the validation tasks will use.
- [10 — Test and conformance strategy](../10-conformance.md): how the implementation is tested.
- [Seeded-failure demonstration](../../examples/demo/catch.mjs): five false completion claims, each caught.
- Contract tasks `PL-SEED-01` to `PL-SEED-03` in `proofline.json`: the planned customer, product and pricing validation.
