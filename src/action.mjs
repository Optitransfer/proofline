import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PROOFLINE_LINK = 'https://github.com/Optitransfer/proofline';
const CLI = fileURLToPath(new URL('../bin/proofline.mjs', import.meta.url));
const SHA = /^[0-9a-f]{40}$/;
const EXIT_DECISION = new Map([[0, 'PASS'], [1, 'FAIL'], [2, 'BLOCKED']]);

function cleanText(value, limit = 500) {
  return String(value ?? '')
    .replace(/\x1b\][^\x07]*(?:\x07|\x1b\\)/g, '')
    .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '')
    .replace(/https?:\/\/[^\s/:@]+:[^\s/@]+@/gi, 'https://[redacted]@')
    .replace(/\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g, '[redacted]')
    .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi, '$1 [redacted]')
    .replace(/([A-Z][A-Z0-9_]*(?:TOKEN|SECRET|PASSWORD|KEY))=([^\s]+)/g, '$1=[redacted]')
    .split(/\r?\n/, 1)[0]
    .trim()
    .slice(0, limit);
}

function markdown(value) {
  return cleanText(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/([\\`[\]])/g, '\\$1');
}

function revision(root, ref, label) {
  const run = spawnSync('git', ['rev-parse', '--verify', '--quiet', '--end-of-options', `${ref}^{commit}`], {
    cwd: root, encoding: 'utf8',
  });
  const value = (run.stdout || '').trim();
  if (run.error || run.status !== 0 || !SHA.test(value)) throw new Error(`${label} revision could not be resolved to an exact commit`);
  return value;
}

function booleanInput(value, name) {
  if (/^(true|false)$/i.test(value)) return value.toLowerCase() === 'true';
  throw new Error(`${name} must be true or false`);
}

function childEnvironment() {
  const env = {
    ...process.env,
    PROOFLINE_REPOSITORY_VISIBILITY: 'public',
  };
  delete env.NODE_TEST_CONTEXT;
  delete env.PROOFLINE_AGENT_ROLE;
  delete env.PROOFLINE_MODEL;
  delete env.PROOFLINE_TRACE;
  return env;
}

export function parseCliOutput(stdout, status) {
  let output;
  try {
    output = JSON.parse(stdout);
  } catch {
    throw new Error(`Could not parse Proofline JSON output (exit ${status})`);
  }
  if (!output || typeof output !== 'object' || Array.isArray(output)) throw new Error('Proofline JSON output is not an object');
  return { output, status };
}

function runCli(root, args) {
  const run = spawnSync(process.execPath, [CLI, ...args], {
    cwd: root,
    env: childEnvironment(),
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });
  if (run.error || run.status === null) throw new Error('Proofline CLI could not be executed');
  return parseCliOutput(run.stdout, run.status);
}

function matchingDecision(status, decision, label) {
  const expected = EXIT_DECISION.get(status);
  if (!expected || decision !== expected) throw new Error(`${label} exit status and decision do not agree`);
  return expected;
}

function publicCriteria(results) {
  if (!Array.isArray(results)) return [];
  return results.slice(0, 200).map((result) => ({
    id: cleanText(result?.id, 160),
    type: cleanText(result?.type, 80),
    mandatory: result?.mandatory !== false,
    status: cleanText(result?.status, 40),
    detail: cleanText(result?.detail),
  }));
}

function actionable(output, decision) {
  if (decision === 'PASS') return null;
  const lists = decision === 'BLOCKED' ? [output.blocked, output.failing] : [output.failing, output.blocked];
  for (const list of lists) {
    if (Array.isArray(list)) {
      const found = list.find((item) => typeof item === 'string' && item.trim());
      if (found) return cleanText(found);
    }
  }
  const result = Array.isArray(output.results)
    ? output.results.find((item) => item?.mandatory !== false && item?.status !== 'pass')
    : null;
  if (result) return cleanText(`${result.id || 'criterion'} ${String(result.status || 'unknown').toUpperCase()}: ${result.detail || 'no detail supplied'}`);
  return `Proofline returned ${decision} without an actionable failure; inspect the sanitized criterion results`;
}

function summaryMarkdown(state) {
  return [
    '## Proofline Acceptance Gate',
    '',
    `[Proofline](${PROOFLINE_LINK})`,
    '',
    `- Task: \`${markdown(state.task)}\``,
    `- Base: \`${state.base || 'unresolved'}\``,
    `- Head: \`${state.head || 'unresolved'}\``,
    `- Result: **${state.decision}**`,
    `- First actionable failure: ${state.first_actionable_failure ? markdown(state.first_actionable_failure) : 'None'}`,
    '',
  ].join('\n');
}

function writeReport(file, state) {
  const report = {
    schema: 'https://proofline.dev/action-report/v1',
    proofline: PROOFLINE_LINK,
    task: cleanText(state.task, 160),
    base: state.base,
    head: state.head,
    decision: state.decision,
    exit_code: state.exit_code,
    first_actionable_failure: state.first_actionable_failure,
    criteria: state.criteria,
  };
  fs.writeFileSync(file, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
}

function writeOutputs(file, values) {
  if (!file) return;
  for (const [name, value] of Object.entries(values)) {
    if (/\r|\n/.test(value)) throw new Error(`GitHub output ${name} contains a newline`);
    fs.appendFileSync(file, `${name}=${value}\n`, 'utf8');
  }
}

function main() {
  const root = process.env.GITHUB_WORKSPACE || process.cwd();
  const temporary = process.env.RUNNER_TEMP || os.tmpdir();
  const directory = fs.mkdtempSync(path.join(temporary, 'proofline-action-'));
  const report = path.join(directory, 'report.json');
  const receipt = path.join(directory, 'receipt.json');
  const summary = process.env.GITHUB_STEP_SUMMARY || path.join(directory, 'step-summary.md');
  const state = {
    task: cleanText(process.env.INPUT_TASK, 160) || 'unspecified',
    base: null,
    head: null,
    decision: 'BLOCKED',
    exit_code: 2,
    first_actionable_failure: 'The Proofline action did not run',
    criteria: [],
  };
  const block = (error) => {
    state.decision = 'BLOCKED';
    state.exit_code = 2;
    state.first_actionable_failure = cleanText(error?.message || error || 'Proofline action failed');
  };

  try {
    const task = process.env.INPUT_TASK?.trim();
    const baseInput = process.env.INPUT_BASE?.trim();
    if (!task) throw new Error('task input is required');
    if (/[\x00-\x1f\x7f]/.test(task)) throw new Error('task input contains control characters');
    if (!baseInput) throw new Error('base input is required');
    if (/\r|\n|\x00/.test(baseInput)) throw new Error('base input contains control characters');
    const wantsReceipt = booleanInput(process.env.INPUT_RECEIPT || 'false', 'receipt input');
    const role = process.env.INPUT_ROLE?.trim() || '';
    state.task = task;
    state.head = revision(root, 'HEAD', 'head');
    state.base = revision(root, baseInput, 'base');

    const gate = runCli(root, [ 'gate', task, '--root', root, '--base', state.base, '--json', '--fresh', '--skip-pushed' ]);
    state.decision = matchingDecision(gate.status, gate.output.decision, 'Proofline gate');
    state.exit_code = gate.status;
    if (gate.output.task !== task || gate.output.base !== state.base || gate.output.head !== state.head) {
      throw new Error('Proofline gate returned revisions or a task that do not match the consumer checkout');
    }
    state.criteria = publicCriteria(gate.output.results);
    if (state.decision === 'PASS' && state.criteria.some((criterion) => criterion.mandatory && criterion.status !== 'pass')) {
      throw new Error('Proofline gate returned PASS with a non-passing mandatory criterion');
    }
    state.first_actionable_failure = actionable(gate.output, state.decision);

    if (wantsReceipt) {
      const args = ['receipt', task, '--root', root, '--base', state.base, '--out', receipt, '--json'];
      if (role) args.push('--role', role);
      const built = runCli(root, args);
      const receiptDecision = matchingDecision(built.status, built.output?.predicate?.decision, 'Proofline receipt');
      if (receiptDecision !== state.decision || built.output.exitCode !== state.exit_code) {
        throw new Error('Proofline receipt decision differs from the gate decision');
      }
      if (built.output?.predicate?.base?.gitCommit !== state.base || built.output?.predicate?.head?.gitCommit !== state.head) {
        throw new Error('Proofline receipt revisions differ from the consumer checkout');
      }
      const envelope = JSON.parse(fs.readFileSync(receipt, 'utf8'));
      if (!Array.isArray(envelope.signatures)) throw new Error('Proofline receipt has no valid signature list');
      if (!role && (built.output.signed !== false || envelope.signatures.length !== 0)) {
        throw new Error('Receipt without a role must be unsigned');
      }
      state.receipt = receipt;
    }
  } catch (error) {
    block(error);
  }

  try {
    writeReport(report, state);
  } catch (error) {
    block(`Could not write sanitized JSON report: ${error.message}`);
  }

  try {
    fs.appendFileSync(summary, summaryMarkdown(state), 'utf8');
  } catch (error) {
    block(`Could not write GitHub step summary: ${error.message}`);
    try {
      writeReport(report, state);
    } catch (reportError) {
      block(`Could not write sanitized JSON report: ${reportError.message}`);
    }
  }

  try {
    writeOutputs(process.env.GITHUB_OUTPUT, {
      decision: state.decision,
      report,
      receipt: state.receipt || '',
      summary,
    });
  } catch (error) {
    block(`Could not write GitHub action outputs: ${error.message}`);
    try {
      writeReport(report, state);
    } catch {}
  }

  process.stdout.write(`Proofline ${cleanText(state.task, 160)}: ${state.decision}\n`);
  if (state.decision !== 'PASS') process.stderr.write(`${state.first_actionable_failure}\n`);
  process.exitCode = state.exit_code;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    process.stderr.write(`Proofline action BLOCKED: ${cleanText(error?.message || 'action initialization failed')}\n`);
    process.exitCode = 2;
  }
}
