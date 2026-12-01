# 03 — Domain model and terminology

## Current entities

- **Task contract:** the `proofline/1` JSON document at `proofline.json`, containing defaults, forbidden rules, phases, tasks, and optional CI task selection.
- **Task:** an ID, title, phase, optional owner/dependencies/requirements/description, allowed scope, acceptance criteria, and stop rules.
- **Proposal:** candidate contract bytes stored by hash under `.proofline/proposals/`; guided `task` creates one and `contract approve` applies it only after confirmation.
- **Approval marker:** a regular local file named for the approved raw contract bytes. It is distinct from the owner signature.
- **Owner signature:** `proofline.json.sig` over the canonical contract hash, verified against `guard/owner.pub` once that pin exists.
- **Base revision:** the Git revision used for scope, forbidden-action, red-green, and contract-change comparisons.
- **Criterion result:** one verifier outcome with status, detail, and optional structured evidence.
- **Claim:** an agent-authored report line reconciled against the independent gate result; it is never proof by itself.
- **Evidence entry:** one hash-chained JSON object in `.proofline/evidence.jsonl`.
- **Gate report:** timestamped and latest JSON/Markdown files describing one task decision, revision, base, contract hash, criteria, claims, and limitations.
- **Receipt:** a contract-bound DSSE envelope at L0/L1, or the separate zero-config inference JSON produced without a task.

There is no general persisted **Run**, **Event**, **Finding**, or **Exception** object matching the original proposed run-directory model. Those words in older design material should not be read as current schemas.

## Trust distinctions

| Item | What it establishes | What it cannot establish alone |
|---|---|---|
| Agent statement | The agent asserted something | That the assertion is true |
| Exit code | A process returned a status | That the command tested the right property |
| Test output | A command produced recorded output | That coverage or the acceptance oracle is sufficient |
| Git diff | Paths changed between revisions | That all changes are justified |
| Evidence hash chain | Recorded entries have not been edited without detection | That entries are true, complete, or safe from replacement by a same-user actor |
| Owner signature | The pinned owner key signed the contract hash | That the criteria are sufficient or the key is uncompromised |
| L0 receipt | Proofline wrote an unsigned result envelope | Authenticity |
| L1 receipt | A verified agentkey signed the recorded bytes | Independent CI identity, semantic correctness, or key safety |
| HiveVault digest | A requested context-service digest was attached | Current-run verification evidence |

## Current result vocabulary

### Criterion results

- `pass`: the verifier met its configured condition.
- `fail`: the verifier ran and did not meet that condition; timeouts in command checks are failures.
- `flaky`: a command failed and then passed on rerun; this is not a pass.
- `error`: the verifier could not establish a result because a tool, base, setup, output, or execution prerequisite failed.
- `blocked`: policy deliberately prevented execution, such as a metric on an overloaded machine or an owner-signature block.

### Gate decisions

- `PASS`: all mandatory and global checks pass on the identified revision and submitted claims match.
- `FAIL`: a mandatory criterion failed/was flaky, a forbidden action was found, or a claim mismatch occurred.
- `BLOCKED`: an `error`/`blocked` criterion or a base, contract, signature, environment, or evidence-integrity prerequisite prevents a decision.

### Derived task statuses

`proofline status` derives `not_started`, `in_progress`, `verified`, `failed`, and `blocked` from local task-start and gate entries. `verified` here means the latest derived gate decision is PASS; it is not a claim of product production readiness.

Claim lines may use `done`, `partial`, `not done`, or `blocked`. These are parsed claims, not additional gate states.

## Future design terms

The earlier `passed`, `skipped`, `not_run`, `inconclusive`, `stale`, and `waived` result taxonomy and `partial`/`unverified` terminal delivery states were proposals. Rich waivers, exceptions, finding dispositions, and general run states are not current implementation. Skipped test counts can make a configured `command` criterion fail, but `skipped` is not a standalone criterion status.
