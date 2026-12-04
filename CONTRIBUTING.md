# Contributing

## Current phase

The repository contains a Node.js 22 CLI, an MCP stdio server, deterministic verification logic, Git hooks, receipts, and tests. The package version is `0.2.0`. The local package is Apache-2.0 and has a runtime dependency on `@optitransfer/agentkey`.

The root composite GitHub Action is published on GitHub Marketplace and the CLI on npm; the [distribution ledger](docs/distribution/channels.md) records the evidence for each channel. A hosted GitHub App is a planned direction, not an implemented feature: do not describe it as released, production-ready, or adopted, and do not claim a distribution channel the ledger does not record.

Use [Issues](https://github.com/Optitransfer/proofline/issues) for reproducible bugs and focused proposals, and [Discussions](https://github.com/Optitransfer/proofline/discussions) for questions and broader design discussion.

## Development setup

```bash
npm ci --ignore-scripts
npm test
```

Tests use Node's built-in test runner. Run focused tests with `node --test test/<name>.test.mjs`. Do not weaken tests, raise timeouts, skip cases, or change contract criteria to make a change pass.

The repository's own contract and hooks are authoritative when working on a contract task. Follow `AGENTS.md` and the task brief; do not edit files outside the task scope.

## Change process

1. State the problem and the requirement or task affected.
2. Record assumptions, exclusions, and security implications.
3. Add or update regression tests for behavior changes.
4. Update current-facing documentation when commands, output, paths, dependencies, or limitations change.
5. Update an ADR for a trust-boundary or architectural decision, and the changelog for user-visible changes.
6. Keep design/future material clearly separate from implemented behavior.
7. Do not label a capability implemented until code and repeatable evidence exist.

The [documentation index](docs/00-index.md) identifies current references versus design and future documents. A roadmap entry is not evidence of implementation.

## Review checklist

- Does the change preserve the separation between agent claims and independently rerun checks?
- Are gate decisions described as PASS, FAIL, or BLOCKED, with criterion and derived task statuses kept distinct?
- Are base revision, HEAD, command, environment, and report paths captured accurately?
- Are timeouts, failed processes, missing tools, and unavailable isolation fail-closed rather than silently passing?
- Are command execution and secret exposure documented honestly? The current host runner has no general allowlist or automatic output redaction.
- Are optional integrations really optional, with standalone local behavior preserved?
- Can a reviewer reproduce the result from the identified revision and contract?
- Do documentation changes avoid claims of stable releases, hosted services, production readiness, customers, or adoption without evidence, and match the distribution ledger for every channel they name?

## CI

The workflow in `.github/workflows/proofline.yml` runs on pushes to `main` and pull requests. It uses Node 22, runs `npm ci --ignore-scripts`, executes `node bin/proofline.mjs gate --ci` with the previous branch tip as the base for pushes, and uploads `.proofline/reports/` on both success and failure. It does not run a separate lint, adapter, provenance, or release pipeline.

## Sign-off

Each commit needs a Developer Certificate of Origin sign-off (https://developercertificate.org/). Put this line in the commit message, with the name and email of the commit:

```text
Signed-off-by: Name <email>
```
