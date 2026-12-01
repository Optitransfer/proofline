# 05 — Task lifecycle and state machine

## Current guided lifecycle

```mermaid
flowchart TD
    S[proofline setup] --> T[proofline task: proposal + sha256]
    T --> A[proofline contract approve: review diff + y]
    A --> SIG[proofline contract sign]
    SIG --> N[proofline next: select, activate, pin base]
    N --> W[Agent writes failing test, then implementation]
    W --> V[proofline verify TASK]
    V -->|FAIL or BLOCKED| W
    V -->|PASS| C[Commit and push with hooks enabled]
    C --> G[proofline gate TASK --claims report]
    G -->|claim mismatch, FAIL, or BLOCKED| W
    G -->|PASS and claims accepted| N
```

`setup` creates the contract if needed, installs both Git hooks, configures `.proofline/approvals`, creates the owner key through agentkey, and pins `guard/owner.pub`. `task` writes a generic feature proposal; approval alone applies its bytes and marker. Because the owner pin is present, `contract sign` is required after approval before `next`, `verify`, or `gate`.

`next` honors task dependencies and phase gating, with optional owner lanes. An explicitly requested task must have verified dependencies. The selected task is written to `.proofline/active`, and its start/base is recorded in `.proofline/evidence.jsonl`.

`verify` and `gate` both independently execute checks. In the current CLI, both persist timestamped and latest JSON/Markdown reports and append a gate entry. Claims are optional input, but a submitted mismatch turns an otherwise passing decision into FAIL. `watch` only samples and prints a task gate for a bounded period; it does not advance the lifecycle.

A task can be cleared as landed when its HEAD is on the configured main branch or its current report contains a passing `pushed` criterion. This is local bookkeeping, not a separate terminal decision.

## Current states

There is no general persisted run state machine with `Draft`, `Observed`, `AwaitingApproval`, `Partial`, or `Unverified` states.

### Gate decision

| Decision | Meaning |
|---|---|
| `PASS` | Every mandatory criterion passed, required policy and evidence-chain checks succeeded, and submitted claims match. |
| `FAIL` | A mandatory criterion failed or was flaky, a forbidden action was found, or a claim contradicted the evidence. |
| `BLOCKED` | A check could not run or a base, contract, signature, environment, or evidence-integrity prerequisite was unmet. |

### Criterion and task status

Criteria use `pass`, `fail`, `flaky`, `error`, and `blocked`. `proofline status` derives `not_started`, `in_progress`, `verified`, `failed`, or `blocked` from local task-start and gate entries. Agent report lines may say `done`, `partial`, `not done`, or `blocked`; those strings are claims, not state transitions.

## Base and freshness

Base selection order is `--base`, task `base`, the latest `next` pin, a `Proofline-Base` trailer, then the contract default. A fresh clone whose default base would produce an empty diff is BLOCKED rather than allowed to pass vacuously. Any material change requires rerunning verification; result reuse is disabled by default and limited to clean-tree PASS results for `command` and `metric` on the same HEAD.

Corrective guidance names the configured maximum cycles (`defaults.max_corrective_cycles`, default 3). This is guidance to the agent, not an enforced retry controller or repeated-finding detector.

## Future lifecycle design

The earlier `Draft → Contracted → Running → Observed → Verifying → Reconciling` model, human exception states, and general `partial`/`unverified` terminal outcomes were design proposals. They are not current CLI behavior. Rich waiver records and automated loop detection remain future work.
