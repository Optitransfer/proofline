# Market and competitive landscape

Proofline is establishing a category: independent assurance for autonomous software. It sits beside tools that teams already run, uses their outputs, and answers a question none of them answers by default. This page uses no third-party market figures; the [capability baseline](capability-baseline.md) records what exists, and the [investment thesis](investment-thesis.md) lists what is not yet proven.

## The buyer problem

A team that adopts coding agents gets more changes, written faster, each arriving with a confident summary. Someone still has to decide whether to accept each change. Today that means either reading the diff and rerunning things by hand, or trusting the agent's summary and a green CI run.

The first option costs reviewer time; the second risks accepting work that does not meet the requirement. How large that cost is for real teams is a hypothesis that contract task `PL-SEED-01` will measure.

## Adjacent categories

| Category | The question it answers | The question Proofline answers | Relationship |
|---|---|---|---|
| CI/CD | Did the configured pipeline succeed? | Did this work meet the owner-approved contract for this task? | Proofline runs inside CI through its root Action and uses CI as an execution environment. |
| Testing | Do the tests pass? | Do the tests prove this change, and is the evidence enough for the agreed criteria? | Proofline runs the project's own tests and replays new ones against the base to show they fail without the change. |
| Code review | Does a reviewer approve the diff? | Were the agreed checks met before a reviewer spends time on it? | Proofline narrows what a reviewer must verify by hand; design judgment stays with the reviewer. |
| Agent evaluation | How capable or reliable is an agent in general? | Can this particular delivery claim be verified? | Evaluation benchmarks agents; Proofline checks individual deliveries. |
| Observability | What happened during execution? | Which outcome can be accepted on the evidence? | Execution records are inputs to an acceptance decision, not the decision itself. |
| Software supply-chain security | Where did an artifact and its components come from, and how was it built? | Was the work authorized and independently verified against its requirements? | Both produce verifiable records; Proofline's receipts use the same DSSE envelope format common in supply-chain tooling. |
| Agent governance | What may an agent do? | Was the agreed work actually completed within its approved boundaries? | Governance controls permission before an action; Proofline assures the outcome after it. Proofline is not a runtime authorization gateway. |

Proofline complements each of these categories and replaces none of them. It does not need to own the agents, models, development environments or execution platforms; its job is an independent assurance function across them.

## Substitutes

What teams do today instead, and the gap each leaves:

- **Do nothing:** trust the agent's summary and a green CI run. Nobody checks whether the agreed outcome was met.
- **Manual review:** read the diff and rerun things by hand. This works, but it takes the reviewer time that agents were meant to save.
- **In-house scripts:** custom checks and prompts asking the agent to verify itself. These are rarely tied to agreed criteria and rarely leave evidence someone else can verify.
- **The agent platform's own checks:** verification inside the same product that did the work. This is the strongest substitute, and the weakest on independence: the worker grades its own work.
- **Stricter CI and branch protection:** necessary, and Proofline relies on them, but they show that a pipeline passed, not that a task's contract was met.

## Market-entry logic

1. **Start where the need is concrete and the inputs already exist:** GitHub repositories where teams use coding agents. Revisions, tests and CI are in place.
2. **Distribute free:** the Apache-2.0 CLI on npm and the root Action on GitHub Marketplace, both published.
3. **Validate with design partners:** the customer profile (`PL-SEED-01`) and the pull-request check (`PL-SEED-02`).
4. **Test willingness to pay:** paid pilots with pre-registered measures (`PL-SEED-03`).
5. **Expand to the organization:** the Stage 2 offering in the [product strategy](product-strategy.md), sold to engineering leadership with security and compliance involved.

## Incumbent exposure

These risks are real and are stated as such:

- **Code hosts and CI platforms** could add contract-based acceptance checks to their own products.
- **Agent vendors** could ship built-in verification and evidence.
- **Code review products** could add reconciliation of agent claims.

Proofline's answers are independence from any one agent vendor, local-first deployment, an open-source core, and portability of contracts and evidence across tools. Whether buyers value independence enough to adopt a separate layer is not yet proven.

## Defensibility

The current CLI is not a moat: it is open source and could be reproduced. Signed receipts alone are not a moat either.

The defensibility hypothesis is that value accumulates in five places as more workflows depend on them:

- **A portable assurance contract:** one way to state what an autonomous system must achieve, usable across agents and tools.
- **Independent verification:** a separate authority that decides acceptance instead of trusting the worker's report.
- **Evidence provenance:** verifiable records of what was checked, against which revision, under whose authority.
- **Interoperability** across agents, models, development environments and organizations.
- **Assurance history:** an organization's accumulated, structured evidence, which supports governance and audit and is costly to rebuild elsewhere.

This is a hypothesis about how a moat could form, not an established competitive advantage. It is tested by adoption, not argued into existence.
