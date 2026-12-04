# 08 — Agent integrations

## Current boundary

Proofline does not currently implement a normalized vendor-adapter/event framework. Current integrations are the agent-independent MCP stdio server, Git hooks, and a Claude Code Stop hook.

Agent neutrality is a strategic direction in the [product strategy](strategy/product-strategy.md): the same contracts and evidence should apply whichever agent does the work. Today that neutrality comes from the CLI and the MCP boundary; a general adapter framework is not implemented.

### MCP

Start the server with `proofline mcp` or `npm run mcp`. It uses newline-delimited JSON-RPC 2.0 over stdio. [examples/mcp-config.json](../examples/mcp-config.json) shows the configuration shape.

| Tool | Current purpose |
|---|---|
| `contract_create` | Add a task contract and return validation problems. |
| `task_next` | Select and activate the next unblocked task; supports `owner`. |
| `evidence_record` | Append agent-side evidence, which never passes a gate by itself. |
| `verify` | Run independent checks and return the decision and corrective prompt; supports `claims`, `base`, and `fresh`. |
| `gate` | Run the gate, persist reports/evidence, and return the decision; supports `claims`, `base`, and `fresh`. |
| `report` | Return the latest task report. |
| `status` | Return task/phase status and evidence-chain integrity; supports `owner`. |
| `receipt` | Build a contract receipt with `task`, or zero-config inference without it; supports `base`, `role`, and `vault`. |
| `verify_receipt` | Verify a receipt offline; supports `recompute` and `base`. |

MCP receipt output always uses the default path; an `out` argument is rejected. MCP does not expose `--isolated`, `--all`, `--ci`, or arbitrary CLI flags. Owner-signature checks still apply before contract task execution and receipt creation.

### Claude Code Stop hook

`proofline setup --agent claude-code` or `proofline connect claude-code` appends a Stop hook to `~/.claude/settings.json` without removing existing Stop hooks. `proofline hook stop` reads the hook payload and runs zero-config receipt inference for new session commits, staying quiet when there is nothing new.

This hook does not observe every tool call or turn agent messages into trusted evidence. It uses commit/session timing and Git history to select a base and has the limitations of zero-config inference described in [receipt.md](receipt.md).

### Git hooks

`init`/`setup` installs pre-commit and pre-push checks and preserves an existing hook as `<hook>.proofline-prev`. Git hooks enforce repository workflow; they are not a vendor lifecycle event adapter. Client-side hook skipping remains possible, so independent CI is required for a stronger boundary.

## Future adapter design, not implemented

The earlier proposal for `run_started`, `agent_message`, `tool_invocation_*`, `workspace_changed`, `check_*`, `approval_*`, and `adapter_error` events, plus adapter conformance suites and observe-mode vendor adapters, remains future design. No Codex adapter or generalized observer is currently shipped.

Any future adapter must treat tool arguments and agent text as untrusted, preserve correlation where possible, document missing signals, and never convert a host completion event directly into PASS. The CLI, MCP, and future integrations must share the same contract-signature and verification boundaries.

The root composite GitHub Action, published on GitHub Marketplace (see the [distribution ledger](distribution/channels.md)), is a distribution channel for the CLI, not an agent adapter. A hosted GitHub App is a planned distribution direction, not a current adapter. Its concept includes managed runners, key management, retention/export, and GitHub billing, but it is not implemented, production-ready, or adopted.
