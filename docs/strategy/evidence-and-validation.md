# Evidence and validation

This page separates five kinds of statement about Proofline: what has been measured, what anyone can reproduce, what the test suite backs, what is hypothesized about the product, and what is assumed commercially. Nothing appears under "measured" that was not measured. It builds on the [metrics framework](../14-metrics.md) and the [test and conformance strategy](../10-conformance.md); the [capability baseline](capability-baseline.md) records the status of each capability.

## Measured results

| Measurement | Result | Revision and environment | How to reproduce |
|---|---|---|---|
| Full test suite | 234 of 234 tests pass, in about 46 seconds | Revision `489ca5a`, Node.js 22 on Linux, with Docker running for the isolation test | `npm ci --ignore-scripts && npm test` |
| Red-then-green demonstration | Ends `Demo OK: FAIL then PASS` | Same revision and environment, no network needed | `npm run demo` |
| Seeded-failure demonstration | Five false completion claims caught, the real work passed | Same revision and environment | `node examples/demo/catch.mjs` |

There are no measurements from real teams yet: no pilot data, no validation-time figures, no false-block rates and no adoption numbers. The isolation test needs a running container runtime; without one it reports the missing runtime and fails rather than passing.

## Reproducible demonstrations

Each demonstration creates a throwaway repository under the system temp directory and needs no account or network.

**`npm run demo`** (`examples/demo/demo.mjs`)
- *Shows:* a task is refused while its criteria fail and accepted once the real change lands, with the new test replayed against the base to prove it fails without the change.
- *Does not show:* anything about real teams or real codebases; the scenario is written by the maintainers.

**`node examples/demo/catch.mjs`**
- *Shows:* five ways an agent can report work as done without doing it, each caught: a false report with no work and a commit that does not exist; a test that passes without proving the change; a skipped test with a raised timeout; an edit outside the task's scope; and a weakened contract, refused by the pre-commit hook. The genuine work then passes.
- *Does not show:* a detection rate in the field. Scope, grep, wiring and forbidden-change checks are heuristics with known evasions, listed in [09 — Security](../09-security.md).

**The `consumer-smoke` job** in `.github/workflows/proofline.yml`
- *Shows:* the root Action runs end to end on every pull request to this repository.
- *Does not show:* use by any other repository.

## Technical claims backed by tests

| Claim | Tests |
|---|---|
| Failed, timed-out, flaky or unrunnable checks never become PASS | `test/verifier_fail_closed.test.mjs`, `test/verify.test.mjs` |
| An agent's report line is rejected when it conflicts with the evidence | `test/claims.test.mjs`, `test/claims_crit.test.mjs` |
| A contract without a valid owner signature is refused once the owner key is pinned | `test/contract_sig.test.mjs`, `test/trust_boundary.test.mjs` |
| Skipped tests, raised timeouts, removed assertions, deleted tests and hook bypasses are flagged | `test/forbidden.test.mjs`; known evasions are recorded as coverage limits (`test/evasions.test.mjs`) |
| Edits, deletions or reordering in the evidence log are detected | `test/evidence.test.mjs` |
| Receipts verify offline; a receipt without a signing role is unsigned L0, and a self-declared L2 is rejected | `test/verify_receipt_offline.test.mjs`, `test/receipt.test.mjs`, `test/trust_boundary.test.mjs` |
| Work is "pushed" only when HEAD is at or beneath the remote branch tip; an unreachable remote is never a pass | `test/pushed-under-tip.test.mjs` |

The full list of required negative behaviors is in the [conformance strategy](../10-conformance.md#current-negative-behavior).

## Hypotheses

These are product hypotheses. Each must be measured before it is stated as a result.

- Proofline catches meaningful omissions and false completion claims at an acceptable cost in latency, false blocks and reviewer attention: the product question in the [metrics framework](../14-metrics.md).
- On real teams, it lowers the median human time to validate an agent-authored pull request by at least 20 percent.
- Its false-block rate stays below 5 percent, with zero false PASS results on seeded negatives.
- It adds under two minutes of CI latency per pull request.

The numerical targets are the pre-registered targets of contract task `PL-SEED-03`.

## Unvalidated commercial assumptions

| Assumption | Tested by |
|---|---|
| GitHub-first teams that use coding agents carry a material validation burden | `PL-SEED-01`: consented interviews |
| The economic buyer is the engineering leader accountable for agent adoption | `PL-SEED-01` |
| The pull-request check fits real merge workflows | `PL-SEED-02`: design partners |
| Teams will pay, and will pay for independence from their agent platform | `PL-SEED-03`: paid pilots |
| Pricing on verified work fits buyers better than per-seat pricing | `PL-SEED-03` |

See the [commercial model](commercial-model.md) for the reasoning behind each assumption.

## Public validation programme

The metrics framework is the basis of a public validation programme:

1. Pre-register the measures, baselines and targets before each pilot starts, as `PL-SEED-03` requires.
2. Record the exact base, HEAD, contract hash and environment for every measured run.
3. Label findings as true positive, false positive, duplicate or inconclusive in a separate review set.
4. Publish results on this page with their denominators and limitations, and never generalize from a small sample.
5. Business outcomes (interview counts, pilot approvals, paid commitments, prices) are attested by the owner; an agent or its tests cannot produce them.

Until those steps produce data, the sections above stay as they are: measured results come only from this repository's own tests and demonstrations.
