import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { makeTask, skeleton } from '../src/contract.mjs';
import { parseCliOutput } from '../src/action.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const ACTION = path.join(ROOT, 'src', 'action.mjs');
const LINK = 'https://github.com/Optitransfer/proofline';
const TASK = 'TASK-1';

function git(cwd, args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
}

function consumer(t, verifier) {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'pl-action-consumer-'));
  const root = path.join(temporary, 'repo');
  const runner = path.join(temporary, 'runner');
  fs.mkdirSync(root);
  fs.mkdirSync(runner);
  t.after(() => fs.rmSync(temporary, { recursive: true, force: true }));
  git(root, ['init', '-q', '-b', 'main']);
  git(root, ['config', 'user.name', 'action fixture']);
  git(root, ['config', 'user.email', 'action@example.test']);
  const contract = skeleton('action-consumer');
  contract.tasks = [makeTask({
    id: TASK,
    title: 'Consumer acceptance task',
    scope: ['**'],
    criteria: [{ id: `${TASK}-AC01`, statement: 'consumer criterion', verifier }],
  })];
  fs.writeFileSync(path.join(root, '.gitignore'), '.proofline/\n');
  fs.writeFileSync(path.join(root, 'package.json'), '{ "type": "module" }\n');
  fs.writeFileSync(path.join(root, 'proofline.json'), `${JSON.stringify(contract, null, 2)}\n`);
  git(root, ['add', '-A']);
  git(root, ['commit', '-q', '-m', 'base']);
  const base = git(root, ['rev-parse', 'HEAD']);
  git(root, ['commit', '-q', '--allow-empty', '-m', 'consumer change']);
  const head = git(root, ['rev-parse', 'HEAD']);
  return { root, runner, base, head, temporary };
}

function outputs(file) {
  if (!fs.existsSync(file)) return {};
  return Object.fromEntries(fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean).map((line) => {
    const at = line.indexOf('=');
    return [line.slice(0, at), line.slice(at + 1)];
  }));
}

function runAction(fixture, overrides = {}) {
  const output = path.join(fixture.runner, 'github-output');
  const summary = path.join(fixture.runner, 'step-summary.md');
  const env = {
    ...process.env,
    GITHUB_WORKSPACE: fixture.root,
    GITHUB_OUTPUT: output,
    GITHUB_STEP_SUMMARY: summary,
    RUNNER_TEMP: fixture.runner,
    INPUT_TASK: TASK,
    INPUT_BASE: fixture.base,
    INPUT_ROLE: '',
    INPUT_RECEIPT: 'false',
    AGENTKEY_HOME: path.join(fixture.temporary, 'agentkey'),
    PROOFLINE_REPOSITORY_VISIBILITY: 'public',
  };
  delete env.PROOFLINE_AGENT_ROLE;
  delete env.GITHUB_TOKEN;
  delete env.GH_TOKEN;
  Object.assign(env, overrides);
  const run = spawnSync(process.execPath, [ACTION], { cwd: fixture.root, env, encoding: 'utf8' });
  const reportPath = outputs(output).report;
  const report = reportPath && fs.existsSync(reportPath) ? JSON.parse(fs.readFileSync(reportPath, 'utf8')) : null;
  return { run, output: outputs(output), report, summaryPath: summary };
}

function assertRevisions(fixture, result, decision) {
  assert.equal(result.run.status, decision === 'PASS' ? 0 : decision === 'FAIL' ? 1 : 2, result.run.stderr);
  assert.equal(result.output.decision, decision);
  assert.equal(result.report.decision, decision);
  assert.equal(result.report.task, TASK);
  assert.equal(result.report.base, fixture.base);
  assert.equal(result.report.head, fixture.head);
  assert.match(result.report.base, /^[0-9a-f]{40}$/);
  assert.match(result.report.head, /^[0-9a-f]{40}$/);
  assert.equal(result.report.proofline, LINK);
  assert.equal(result.output.summary, result.summaryPath);
  const summary = fs.readFileSync(result.summaryPath, 'utf8');
  assert.match(summary, /\[Proofline\]\(https:\/\/github\.com\/Optitransfer\/proofline\)/);
  assert.ok(summary.includes(`Task: \`${TASK}\``));
  assert.ok(summary.includes(`Base: \`${fixture.base}\``));
  assert.ok(summary.includes(`Head: \`${fixture.head}\``));
  assert.ok(summary.includes(`Result: **${decision}**`));
  assert.match(summary, /First actionable failure:/);
}

test('consumer fixture returns PASS and publishes only a sanitized report', (t) => {
  const fixture = consumer(t, { type: 'command', cmd: 'node -e "process.exit(0)"' });
  const result = runAction(fixture);
  assertRevisions(fixture, result, 'PASS');
  assert.equal(result.report.exit_code, 0);
  assert.equal(result.report.first_actionable_failure, null);
  assert.equal(result.output.receipt, '');
  assert.equal(fs.existsSync(result.output.report), true);
  const publicBytes = fs.readFileSync(result.output.report, 'utf8');
  assert.doesNotMatch(publicBytes, /out_tail|corrective_prompt|stdout|stderr|telemetry/);
});

test('consumer fixture returns FAIL with its first actionable failure and no raw output tail', (t) => {
  const secret = 'ghp_actionFixtureSecretMustNotLeak1234567890';
  const fixture = consumer(t, { type: 'command', cmd: `node -e "console.error('${secret}'); process.exit(1)"` });
  const result = runAction(fixture);
  assertRevisions(fixture, result, 'FAIL');
  assert.equal(result.report.exit_code, 1);
  assert.match(result.report.first_actionable_failure, /TASK-1-AC01/);
  const publicBytes = `${fs.readFileSync(result.output.report, 'utf8')}\n${fs.readFileSync(result.summaryPath, 'utf8')}`;
  assert.doesNotMatch(publicBytes, new RegExp(secret));
  assert.doesNotMatch(publicBytes, /out_tail|corrective_prompt/);
});

test('consumer fixture preserves BLOCKED and its exact revisions', (t) => {
  const fixture = consumer(t, { type: 'command', cmd: 'proofline-command-that-does-not-exist' });
  const result = runAction(fixture);
  assertRevisions(fixture, result, 'BLOCKED');
  assert.equal(result.report.exit_code, 2);
  assert.match(result.report.first_actionable_failure, /could not run|command not found/);
});

test('a planted verifier fault is BLOCKED rather than green', (t) => {
  const fixture = consumer(t, { type: 'planted_verifier_fault' });
  const result = runAction(fixture);
  assertRevisions(fixture, result, 'BLOCKED');
  assert.match(result.report.first_actionable_failure, /deterministic verifier|could not run/);
});

test('fork pull requests need no token and can emit an unsigned receipt', (t) => {
  const fixture = consumer(t, { type: 'command', cmd: 'node -e "process.exit(0)"' });
  const event = path.join(fixture.runner, 'event.json');
  fs.writeFileSync(event, JSON.stringify({ pull_request: { base: { sha: fixture.base }, head: { sha: fixture.head } } }));
  const result = runAction(fixture, {
    GITHUB_EVENT_NAME: 'pull_request',
    GITHUB_EVENT_PATH: event,
    INPUT_RECEIPT: 'true',
  });
  assertRevisions(fixture, result, 'PASS');
  assert.ok(result.output.receipt);
  const envelope = JSON.parse(fs.readFileSync(result.output.receipt, 'utf8'));
  assert.deepEqual(envelope.signatures, []);
  const statement = JSON.parse(Buffer.from(envelope.payload, 'base64').toString('utf8'));
  assert.equal(statement.predicate.level, 'L0');
  assert.equal(statement.predicate.base.gitCommit, fixture.base);
  assert.equal(statement.predicate.head.gitCommit, fixture.head);
});

test('malformed successful CLI output is rejected instead of becoming a decision', () => {
  assert.throws(() => parseCliOutput('not json\n', 0), /parse Proofline JSON output \(exit 0\)/);
  assert.throws(() => parseCliOutput('[]\n', 0), /not an object/);
  assert.deepEqual(parseCliOutput('{"decision":"PASS"}\n', 0), { output: { decision: 'PASS' }, status: 0 });
});

test('a step-summary write failure turns a passing gate BLOCKED', (t) => {
  const fixture = consumer(t, { type: 'command', cmd: 'node -e "process.exit(0)"' });
  const summaryDirectory = path.join(fixture.runner, 'summary-is-a-directory');
  fs.mkdirSync(summaryDirectory);
  const result = runAction(fixture, { GITHUB_STEP_SUMMARY: summaryDirectory });
  assert.equal(result.run.status, 2, result.run.stderr);
  assert.equal(result.output.decision, 'BLOCKED');
  assert.equal(result.report.decision, 'BLOCKED');
  assert.match(result.report.first_actionable_failure, /summary/i);
  assert.equal(result.report.base, fixture.base);
  assert.equal(result.report.head, fixture.head);
});
