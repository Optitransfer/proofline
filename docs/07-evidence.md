# 07 — Evidence model

## Actual evidence entry

Proofline appends JSON objects to `.proofline/evidence.jsonl`. Each entry has this envelope:

| Field | Meaning |
|---|---|
| `seq` | Zero-based sequence number. |
| `ts` | ISO timestamp. |
| `type` | Entry type, such as `init`, `task_started`, `contract_task_added`, `claim`, `result`, `gate`, or a caller-supplied evidence type. |
| `actor` | `proofline` by default, or `agent` for submitted claims. |
| `data` | Type-specific payload. |
| `prev` | Previous entry hash, or 64 zeroes for genesis. |
| `hash` | SHA-256 of the canonical entry body without `hash`. |

There is no uniform `schema_version`, `evidence_id`, `run_id`, `requirement_ids`, `redactions`, or `supersedes` field. Revision, contract hash, criterion, and result data live inside `data` where relevant. `seq` and `hash` identify entries; failed history is appended rather than rewritten.

Writes serialize the read-tail/append transaction with a per-log lock, then use append mode and `fsync`. `proofline evidence verify` checks sequence continuity, previous hashes, and every entry hash. An edit, deletion, or reorder breaks verification and blocks subsequent gates. This is tamper evidence, not protection against a same-user actor replacing the whole log and other local state.

## Command and metric evidence

A `command` criterion records the command, exit, duration, timeout flag, parsed test counts, output tail, and output digest where available. A failed command can be rerun according to `defaults.flaky_reruns`; evidence then retains `first` and `rerun`.

| Field | Current behavior |
|---|---|
| `cmd`, `exit`, `ms`, `timedOut` | Command as run, exit code, duration, and timeout state. |
| `counts` | Recognized Node test counts: tests, pass, fail, skipped, todo, and cancelled. Other output formats may provide no counts. |
| `out_tail` | Last 1,200 characters of stdout/stderr. |
| `failing` | Up to 100 recognized failing Node test names, without skip/todo entries or duplicates. |
| `failing_total` | Total when more than 100 failing names were found. |
| `output_sha256` | Digest of captured output where recorded. |

Metric evidence includes the measured value and machine context such as load, CPU count, and resolved Node version. A busy machine above `defaults.max_load_per_cpu` is blocked before the bench runs.

**Output is not automatically secret-redacted.** Contract commands run with user permissions, and captured tails or structured evidence can contain sensitive values. Do not print secrets from checks; review artifacts before exporting them.

## Reports and other local artifacts

A CLI verify/gate writes:

```text
.proofline/reports/<TASK>-<timestamp>.json
.proofline/reports/<TASK>-<timestamp>.md
.proofline/reports/<TASK>-latest.json
.proofline/reports/<TASK>-latest.md
```

Reports include task/revision/base/contract hash, criterion results, failing test names, reused results, measured values, forbidden actions, blockers, claims, changed scope, corrective instructions, status vocabulary, and known limitations. There is no separate `runs/<run-id>/report.json` store.

Contract receipts default to `.proofline/receipts/<head-sha7>.json`. Their trust semantics are in [receipt.md](receipt.md). Guided proposals, approval configuration, active-task state, and optional cache pointers use other files under `.proofline/`.

## Optional result reuse

With `defaults.reuse_results` enabled, a fresh clean-tree PASS for `command` or `metric` is appended as a `result` entry. `.proofline/cache/<key>.json` points to its sequence and hash. Reuse requires the same key and HEAD, a clean tree, an intact chain, matching entry hash, acceptable age, and metric load constraints. Reports name reused entries explicitly. A FAIL, flaky, blocked, or error result is not cached.

## Portability and export limits

JSON/Markdown reports and JSON receipts can be copied without running Proofline, but there is no general versioned run bundle, evidence-export command, or full decision replay format. Offline `verify-receipt` checks signatures/schema/subjects; optional `--recompute` reruns selected base-relative evidence. Raw source, complete command output, secrets, and external tool state are not automatically packaged or reproduced.

## Future evidence design

The earlier normalized event ledger, redaction metadata, requirement links, finding dispositions, supersession records, and rich exception history remain design proposals. They must not be inferred from the current JSONL envelope.
