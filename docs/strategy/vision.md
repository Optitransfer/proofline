# Vision: independent assurance for autonomous software

Software delivery is moving from people who use AI assistants, to agents that plan, build, test and ship under human direction, to systems that agents keep changing after they are deployed. At each step, more of the work is done by a system that also reports on its own work.

Proofline's position is simple: **the system that does the work should not be the final authority on whether it succeeded.** An independent party should decide, from evidence, against terms the owner set before the work began, and the decision should be checkable later by someone who was not there.

That separation between execution and acceptance is what Proofline builds. Today it applies it to coding-agent tasks in a Git repository; the [capability baseline](capability-baseline.md) lists exactly what exists. The long-term aim is for the same separation to become infrastructure wherever autonomous systems change software.

## Three horizons

### Horizon 1: AI-assisted development (today)

A developer works with a coding agent. The agent writes code, tests and documentation, then says it is done. The question is whether it did what it claims.

Proofline answers that question now. The owner approves and signs a contract of tasks with checkable criteria. Proofline reruns those checks itself, compares the agent's report line with what it measured, gates the commit and the push, and keeps hash-chained evidence and receipts. This is the current product and the entry point.

### Horizon 2: autonomous software delivery

Several agents plan, delegate, implement, review and release. People set objectives, authority and constraints, and step in on exceptions rather than supervising each step.

Two things change. Completion claims outnumber what people can check by reading code, and agents begin accepting other agents' work. Acceptance then has to be a function in its own right, independent of any single agent, model or tool, with evidence a person can audit afterwards. This horizon is a direction for Proofline, not a current capability.

### Horizon 3: continuously evolving software

Agents operate and modify systems after deployment: they adapt to new requirements, update dependencies and change infrastructure. Change becomes continuous, and much of it is never reviewed line by line.

What an organization needs then is a lasting record of each change: what it was authorized to do, what was checked, against which revision, and whether the evidence supported accepting it. This is the long-range direction, not a product claim.

## What stays constant

Four principles hold across all three horizons, and they define the product:

1. **Authority comes first.** An owner states what is to be achieved, in checkable terms, before the work starts. In Proofline today that is the owner-signed contract.
2. **Verification is independent.** Whoever accepts the work does not take the worker's word for it; the checks are rerun.
3. **Evidence is bound to what was checked:** the revision, the criteria and the results.
4. **Conclusions can be verified later,** offline, by someone else. Today that means L0 and L1 receipts; independent L2 attestation is planned.

## Human oversight, by degree

Requiring a person to approve every agent action would make people the bottleneck that autonomy is meant to remove. Oversight should be graduated:

- Agents work on their own inside approved boundaries.
- A person approves when authority or scope changes.
- Exceptions and high-consequence decisions go to a person.
- Afterwards, the evidence lets anyone check what was accepted and why.

Proofline implements the second and fourth of these for contract-defined tasks: contract changes need the owner's approval and signature, and every decision leaves evidence. It is not a runtime authorization gateway for every agent action.

## What Proofline is not

Proofline is not an agent, a model or an orchestration framework, and it does not call a model. It complements CI, tests, code review and observability: it uses their outputs and adds a separate decision about acceptance, as the [market and competitive landscape](market-landscape.md) sets out. It does not prove that software is correct: verification is only as strong as the criteria the owner approved.

## Where this leads

The long-term aim is a portable assurance record. Wherever autonomous systems change software, the owner's terms, the independent checks and the resulting evidence would travel together and could be verified by anyone holding the record. Whether that becomes a common standard depends on adoption that has not happened yet; the [investment thesis](investment-thesis.md) sets out what has to be proven first.
