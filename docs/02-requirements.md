# 02 — Requirements

This is the original design-requirement baseline with current implementation annotations. The IDs remain useful references. Original **MUST/SHOULD/COULD** priorities are not claims of completion, and this document is not an MVP acceptance certificate.

Status annotations below mean **Current** (implemented in the described form), **Partial** (a narrower implementation exists), **Future** (not implemented), or **Changed** (the implementation uses a different explicit model).

## Functional requirements

| ID | Priority | Requirement and current alignment |
|---|---|---|
| REQ-001 | MUST | **Current:** `proofline/1` contracts are created/loaded and validated before task verification. |
| REQ-002 | MUST | **Partial:** criteria, scope, constraints, stop rules, approvals, and signatures exist; there is no general risk-tier/exclusion schema. |
| REQ-003 | MUST | **Partial:** approval markers and owner signatures protect contract bytes, but a same-user agent can still alter local files; stronger enforcement needs repository protections and CI. |
| REQ-004 | MUST | **Future:** no normalized adapter-event observer or event-schema conformance suite. MCP and the Claude Code Stop hook are the current integrations. |
| REQ-005 | MUST | **Changed:** evidence entries have `seq`, `ts`, `type`, `actor`, `data`, `prev`, and `hash`; revision/result fields depend on entry type rather than one uniform schema. |
| REQ-006 | MUST | **Changed:** criteria use `pass`, `fail`, `flaky`, `error`, `blocked`; gate decisions use PASS/FAIL/BLOCKED. The proposed generic five-state model is not used. |
| REQ-007 | MUST | **Partial:** each criterion receives a result and detail; there is no general requirement-exception/waiver resolution model. |
| REQ-008 | MUST | **Current:** `verify` and `gate` independently rerun configured checks and reject unsupported submitted claims. |
| REQ-009 | MUST | **Current:** base-relative changed paths, scope, verifier results, forbidden findings, and claims are compared. |
| REQ-010 | MUST | **Changed:** derived task statuses are `not_started`, `in_progress`, `verified`, `failed`, `blocked`; `partial` and `unverified` are not terminal CLI decisions. |
| REQ-011 | MUST | **Current:** mandatory non-pass results, unrunnable checks, forbidden actions, and evidence-chain/contract failures cannot produce PASS. |
| REQ-012 | MUST | **Partial:** corrective output names the criterion, evidence detail, and next action; requirement IDs are included only when present in task text. |
| REQ-013 | MUST | **Partial:** corrective text names `defaults.max_corrective_cycles` (default 3), but retries are not enforced by a run controller and repeated-finding detection is not implemented. |
| REQ-014 | MUST | **Current:** gates write JSON and Markdown reports under `.proofline/reports/`. |
| REQ-015 | MUST | **Current with qualification:** local checks need no hosted service; `pushed`, installation, and explicit network integrations have their own network requirements. |
| REQ-016 | MUST | **Future:** no rich exception record with actor, rationale, scope, and timestamp. Approval markers and owner signatures are narrower contract-change controls. |
| REQ-017 | SHOULD | **Current:** base/head selection, base-relative diffs, red-green worktrees, and fresh-clone safeguards exist. |
| REQ-018 | SHOULD | **Partial:** signed receipts support offline verification and optional recomputation; general report replay/export is not implemented. |
| REQ-019 | SHOULD | **Future:** no general adapter-event contract. The current integration surface is the CLI/MCP tool set, with compatibility still at a prerelease version. |
| REQ-020 | COULD | **Partial:** explicit `--vault` can attach a local HiveVault digest and note; it cannot satisfy task checks. |

## Non-functional requirements

| ID | Current alignment |
|---|---|
| NFR-001 | Local contract, evidence, verification, and reports work without a hosted service. Remote Git and optional integrations are explicit exceptions. |
| NFR-002 | Gate rules are deterministic for the same resolved inputs, but command tests, metrics, remote state, and external tools can change results. |
| NFR-003 | Reports list criterion results, blockers, forbidden findings, base/head, contract hash, and claims. |
| NFR-004 | Command and metric durations are captured where implemented; no product-level latency promise or aggregate baseline is asserted. |
| NFR-005 | Timeouts and output buffers exist. There is no general command allowlist; optional isolation requires explicit `--isolated` and a supported image/runtime. |
| NFR-006 | No default telemetry or background upload exists. Captured output is not automatically secret-redacted; `--vault` is explicit. |
| NFR-007 | Reports are JSON/Markdown and contract receipts are JSON DSSE envelopes. There is no universal versioned run/report bundle. |
| NFR-008 | Evidence is appended and reports have latest/timestamped files; interrupted or unrunnable checks do not silently become PASS. |
| NFR-009 | Contract schema is `proofline/1` and receipt predicate is `receipt/v1`; a general adapter/report migration policy is future work. |
| NFR-010 | Core tests use local fixtures and Node's test runner without live AI-provider calls. |

## Acceptance interpretation

Do not use the old unchecked MVP list as a release claim. Current evidence is the code, regression tests, and task gate reports for an identified revision. In particular, rich human exceptions, generic adapter observation, and enforced retry/loop control remain incomplete. The current package version is `0.2.0`; publication evidence belongs in `distribution/channels.md`, not in this requirements document.

Requirement changes need a recorded rationale, impact assessment, updated evidence, and an ADR when architecture or trust boundaries change.
