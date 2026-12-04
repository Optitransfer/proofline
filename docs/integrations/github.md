# GitHub Action

The repository root Action runs Proofline as a pull-request check. A consumer adds one workflow step; the job reports `PASS`, `FAIL`, or `BLOCKED`, the first actionable failure, and the exact base and head revisions. The Action does not require secrets, send telemetry by default, or create unsolicited pull-request comments.

## Install

Create `.github/workflows/proofline.yml` in the consumer repository:

```yaml
name: proofline

on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read

jobs:
  proofline:
    name: proofline
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@11d5960a326750d5838078e36cf38b85af677262
        with:
          fetch-depth: 0
      - name: Proofline
        id: proofline
        uses: Optitransfer/proofline@073d7f6eed6bdebe5659795d005e5ff1f357ba23
        with:
          task: TASK-1
          base: ${{ github.event.pull_request.base.sha || github.event.before }}
```

Replace `TASK-1` with the consumer contract's task ID. The `base` expression selects the PR base on `pull_request` and the previous branch tip on `push`. Proofline itself is one workflow step; the pinned checkout is the standard source prerequisite, and no separate runtime setup, dependency install, gate command, or comment step is required. Optional artifact retention is shown below. The full 40-character commit SHA makes the Action revision immutable. Review and update that SHA deliberately. When a stable release is available, resolve the reviewed release to its full commit SHA and pin that commit; do not use a moving branch, version tag, or package dist-tag as the Action reference.

## Permissions

The exact workflow permission is:

```yaml
permissions:
  contents: read
```

All unspecified scopes have no permission. The Action needs no `contents: write`, `pull-requests: write`, `checks: write`, `id-token: write`, repository secrets, or cloud credentials. It uses the job conclusion and summary rather than a privileged comment or check-creation API. If another job needs more access, grant that access only to that job, not to the Proofline job or the whole workflow.

## Fork pull requests

Use the `pull_request` event shown above, never `pull_request_target`. For fork pull requests, GitHub supplies a read-only token and does not supply repository secrets by default. Do not add secret inheritance, write tokens, privileged environments, or self-hosted runners for untrusted fork code.

The required job conclusion is the enforcement signal on same-repository and fork pull requests alike. Reports and artifacts are supplementary evidence. The Action does not comment on the PR or require a write token to communicate its result.

## Sanitized artifacts

The Action writes a sanitized report and exposes its path as `steps.proofline.outputs.report`. Receipts are disabled by default; set `receipt: "true"` in the Action's `with` block to also produce a receipt and expose its path as `steps.proofline.outputs.receipt`. Leaving `role` empty produces L0, not an authenticated L1 receipt.

To retain these files as run artifacts, add this optional step after the Action. It uses the same reviewed upload-artifact pin as this repository's workflow:

```yaml
      - name: Upload sanitized Proofline evidence
        if: always()
        uses: actions/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02
        with:
          name: proofline-evidence-${{ github.run_id }}-${{ github.run_attempt }}
          path: |
            ${{ steps.proofline.outputs.report }}
            ${{ steps.proofline.outputs.receipt }}
          if-no-files-found: warn
```

The run page then provides the report/receipt download links. Keep `path` limited to these Action outputs; the receipt output is empty when receipts are disabled. Do not upload the workspace, the complete `.proofline/` directory, environment variables, credentials, or raw command output.

Sanitization is not a general secret scanner: configure verifier commands so they do not print secrets. Artifact access, retention, and download permissions remain subject to the consumer repository's GitHub settings. A downloadable report or receipt is evidence to inspect, not a replacement for the required job result.

## Required check

1. Open a test pull request and let the workflow run once so GitHub learns the check name.
2. In the default branch's branch-protection rule or ruleset, enable **Require status checks to pass** and select **`proofline`**, the explicit job name in the installation workflow. If the job name is changed, select the new job name instead.
3. Enable the option to require branches to be up to date before merging so the required result applies to the proposed merge, not a stale base.
4. Verify that `FAIL`, `BLOCKED`, cancellation, and a missing required result prevent merging. Apply the same rule to fork and same-repository pull requests.

Do not treat an artifact, a PR comment, or a separately reported success status as the required check. Protect changes to the workflow, contract, and verifier code with code review and CODEOWNERS as appropriate.

## Receipt trust levels

| Level | Meaning |
|---|---|
| **L0 — unsigned** | The receipt has no authenticating signature. A recorded `PASS` does not establish who produced it. |
| **L1 — agent-signed** | A configured agentkey role signed the receipt. This authenticates the recorded bytes to that key, not the adequacy of the contract or the safety of the code. |
| **L2 — CI-verified** | Reserved for a future independent CI attestation flow. The current CLI and root Action do not produce L2 receipts. |

Running in GitHub Actions, uploading a sanitized receipt, or making a check required does not promote L0 or L1 evidence to L2. See the [receipt guide](../receipt.md) for verification behavior and limitations.

## Security boundary and seeded failures

The Action re-runs checks from the pull-request revision. Those PR-code self-tests are not an independent security boundary: a pull request can contain changes to tests, commands, contracts, or workflow code that require human review. An immutable Action SHA pins the Action itself; it does not make consumer-controlled verifier commands independent.

For a public seeded-failure demonstration, clone the repository and run `node examples/demo/catch.mjs`: the script builds a throwaway repository and shows five invalid completion claims failing, followed by the real implementation passing. The `consumer-smoke` job in this repository's workflow also exercises the root composite Action on every pull request. The materials under `fixtures/evasions/` are internal test inputs, not a separate hosted consumer fixture.

The root Action is published on [GitHub Marketplace](https://github.com/marketplace/actions/proofline-acceptance-gate) as Proofline Acceptance Gate; the [distribution ledger](../distribution/channels.md) records the release, its commit, and the owner's signed attestation.
