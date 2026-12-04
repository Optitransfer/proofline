# 14 — Metrics and evaluation

## Status

This is a **proposed evaluation framework**, not a results report. The repository contains no published pilot dataset, measured adoption, customer counts, production-service metrics, or numerical go/no-go results.

This framework is the basis of the public validation programme in the [evidence and validation package](strategy/evidence-and-validation.md). Results are published there only once measured, with their denominators and limitations.

## Product question

Does Proofline catch meaningful omissions and unsupported completion claims at an acceptable cost in latency, false blocks, and reviewer attention?

## Candidate metrics

| Metric | Definition | Current evidence source |
|---|---|---|
| Confirmed omission catches | Human-confirmed missing requirements caught before delivery | Requires an external evaluation ledger; not aggregated by the CLI. |
| False completion claims blocked | Submitted claims rejected because they conflict with gate evidence | Gate JSON `claims` and decision. |
| False-positive blocks | FAIL/BLOCKED outcomes later judged incorrect | Requires human review labels; not automatically known. |
| Missed defects or omissions | Known evaluation issues not detected | Requires an independent issue set. |
| Mandatory criterion coverage | Mandatory criteria with passing current-revision evidence / all mandatory criteria | Gate JSON criterion results. |
| Verification latency | Duration of configured checks and overall added workflow time | Per-command/metric evidence where recorded; overall workflow time needs external measurement. |
| Corrective cycles | Verify/fix repetitions per task | Evidence history; no built-in aggregate metric or enforced loop counter. |
| Reused results | Command/metric PASS results reused instead of rerun | Gate JSON/Markdown `reused` section. |
| Review burden | Human time spent reviewing contracts, findings, and reports | Requires external measurement. |
| Decision reproducibility | Whether rerunning the same identified base/head/contract gives the same result | Reproduction exercise; not a current aggregate score. |

`proofline status` uses `verified` as a derived task status after a PASS gate. Evaluation reports should not confuse that local task label with product-level validation, production readiness, or a hosted L2 attestation.

## Proposed evaluation design

1. Select representative tasks, including clean successes and seeded omissions or false claims.
2. Write and approve acceptance criteria before implementation.
3. Record exact base, HEAD, contract hash, Node version, and command environment.
4. Label findings as true positive, false positive, duplicate, or inconclusive in a separate review set.
5. Measure added time and human interventions, and include the cost of writing adequate contracts.
6. Publish denominators and limitations with any result; do not generalize from a small sample.

The CLI does not automatically label catches, conduct a controlled pilot, or upload telemetry. Optional `pushed`, package-install, and explicitly requested HiveVault operations can use the network; local deterministic checks do not require a hosted Proofline service.

## Go/no-go thresholds

No numerical product threshold is currently asserted. Before an evaluation, define targets for useful catches, false-positive blocks, latency, and review burden. Mandatory regression fixtures should never convert failed, flaky, missing, or unrunnable evidence into PASS.
