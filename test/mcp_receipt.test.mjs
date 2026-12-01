import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { receiptZeroConfig } from '../src/infer.mjs';
import { verifyReceipt } from '../src/verify-receipt.mjs';
import { makeTask, skeleton } from '../src/contract.mjs';

const BIN = path.resolve(import.meta.dirname, '..', 'bin', 'proofline.mjs');
const sh = (cwd, args) => execFileSync('git', args, { cwd, encoding: 'utf8' });

function receiptEnv(extraEnv = {}) {
  const env = { ...process.env, HIVEVAULT_URL: 'http://127.0.0.1:1', HIVEVAULT_TOKEN: '', ...extraEnv };
  if (extraEnv.PROOFLINE_AGENT_ROLE === undefined) delete env.PROOFLINE_AGENT_ROLE;
  return env;
}

function comparableReceipt(receipt) {
  // MCP and CLI each rerun verification, so timestamps, durations, and captured-output hashes are run-specific.
  const copy = JSON.parse(JSON.stringify(receipt));
  const normalize = (predicate) => {
    delete predicate.timestamps;
    const visit = (value) => {
      if (!value || typeof value !== 'object') return;
      for (const key of Object.keys(value)) {
        if (key === 'duration_ms' || key === 'output_sha256') delete value[key];
        else visit(value[key]);
      }
    };
    visit(predicate);
  };
  normalize(copy.predicate);
  const statement = JSON.parse(Buffer.from(copy.envelope.payload, 'base64').toString('utf8'));
  normalize(statement.predicate);
  copy.envelope.payload = Buffer.from(JSON.stringify(statement), 'utf8').toString('base64');
  return copy;
}

function fixture() {
  const r = fs.mkdtempSync(path.join(os.tmpdir(), 'pl-mcp-'));
  sh(r, ['init', '-q', '-b', 'main']);
  sh(r, ['config', 'user.email', 't@t']);
  sh(r, ['config', 'user.name', 't']);
  fs.mkdirSync(path.join(r, 'test'));
  fs.writeFileSync(path.join(r, 'package.json'), JSON.stringify({ type: 'module', scripts: { test: 'node --test' } }) + '\n');
  fs.writeFileSync(path.join(r, 'test', 'ok.test.mjs'), "import test from 'node:test';\ntest('ok', () => {});\n");
  sh(r, ['add', '-A']);
  sh(r, ['commit', '-q', '-m', 'suite']);
  const base = sh(r, ['rev-parse', 'HEAD']).trim();
  fs.writeFileSync(path.join(r, 'not-json.txt'), 'not json\n');
  return { r, base };
}

function ask(root, messages, extraEnv = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [BIN, 'mcp', '--root', root], {
      env: receiptEnv(extraEnv),
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let out = '';
    let err = '';
    const timer = setTimeout(() => {
      child.kill('SIGTERM');
      reject(new Error(`mcp timed out\n${out}\n${err}`));
    }, 60000);
    child.stdout.on('data', (chunk) => { out += chunk; });
    child.stderr.on('data', (chunk) => { err += chunk; });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) reject(new Error(`mcp exited ${code}\n${out}\n${err}`));
      else resolve(out.trim().split('\n').filter(Boolean).map((line) => JSON.parse(line)));
    });
    for (const message of messages) child.stdin.write(JSON.stringify(message) + '\n');
    child.stdin.end();
  });
}

test('receipt and verify_receipt are listed and answer over stdio', async () => {
  const { r, base } = fixture();
  const replies = await ask(r, [
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05' } },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 2, method: 'tools/list' },
    { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'receipt', arguments: { base, role: 'claude-code', vault: true } } },
    { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'verify_receipt', arguments: { path: path.join(r, 'not-json.txt') } } },
  ]);
  assert.equal(replies.length, 4);
  const names = replies[1].result.tools.map((tool) => tool.name).sort();
  assert.deepEqual(names, ['contract_create', 'contract_propose', 'evidence_record', 'gate', 'plan_brief', 'receipt', 'report', 'status', 'task_next', 'verify', 'verify_receipt']);
  const receipt = JSON.parse(replies[2].result.content[0].text);
  assert.deepEqual(receipt, receiptZeroConfig(r, { base }));
  assert.equal(receipt.level, 'L1');
  assert.equal(receipt.exitCode, 0);
  const checked = JSON.parse(replies[3].result.content[0].text);
  assert.deepEqual(checked, await verifyReceipt(path.join(r, 'not-json.txt'), { root: r }));
  assert.equal(checked.exitCode, 1);
  assert.equal(checked.message, 'envelope is not JSON');
});

// With a task, the MCP receipt tool builds the contract receipt for that task (the CLI's `receipt <TASK> --json`),
// not the zero-config one: with no role and an empty AGENTKEY_HOME it is an unsigned L0 receipt for that task.
function taskFixture() {
  const r = fs.mkdtempSync(path.join(os.tmpdir(), 'pl-mcp-task-'));
  sh(r, ['init', '-q', '-b', 'main']);
  sh(r, ['config', 'user.email', 't@t']);
  sh(r, ['config', 'user.name', 't']);
  fs.mkdirSync(path.join(r, 'src'));
  fs.writeFileSync(path.join(r, 'package.json'), JSON.stringify({ type: 'module', scripts: { test: 'node --test' } }) + '\n');
  fs.writeFileSync(path.join(r, '.gitignore'), '.proofline/\n');
  fs.writeFileSync(path.join(r, 'src', 'answer.mjs'), 'export const answer = () => 0;\n');
  const contract = skeleton('mcp-task-fixture');
  contract.tasks = [makeTask({
    id: 'TASK-1',
    title: 'Return the accepted answer',
    scope: ['src/**', 'test/**'],
    criteria: [
      { id: 'TASK-1-AC01', statement: 'the test fails on base and passes now', verifier: { type: 'test_red_green', test_file: 'test/answer.test.mjs', cmd: 'node --test {test}' } },
      { id: 'TASK-1-AC02', statement: 'changes stay in scope', verifier: { type: 'scope' } },
    ],
  })];
  fs.writeFileSync(path.join(r, 'proofline.json'), JSON.stringify(contract, null, 2) + '\n');
  sh(r, ['add', '.gitignore', 'package.json', 'proofline.json', 'src/answer.mjs']);
  sh(r, ['commit', '-q', '-m', 'base']);
  const base = sh(r, ['rev-parse', 'HEAD']).trim();
  fs.writeFileSync(path.join(r, 'src', 'answer.mjs'), 'export const answer = () => 42;\n');
  fs.mkdirSync(path.join(r, 'test'));
  fs.writeFileSync(path.join(r, 'test', 'answer.test.mjs'), "import assert from 'node:assert/strict';\nimport test from 'node:test';\nimport { answer } from '../src/answer.mjs';\ntest('answer', () => assert.equal(answer(), 42));\n");
  sh(r, ['add', 'src/answer.mjs', 'test/answer.test.mjs']);
  sh(r, ['commit', '-q', '-m', 'TASK-1']);
  return { r, base };
}

test('receipt with a task over MCP is the contract receipt for that task, unsigned L0 without a role', async (t) => {
  const { r, base } = taskFixture();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'pl-mcp-empty-home-'));
  t.after(() => { fs.rmSync(r, { recursive: true, force: true }); fs.rmSync(home, { recursive: true, force: true }); });
  const replies = await ask(r, [
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05' } },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'receipt', arguments: { task: 'TASK-1', base } } },
  ], { AGENTKEY_HOME: home, PROOFLINE_REPOSITORY_VISIBILITY: 'private', PROOFLINE_RUN_ID: 'mcp-task-parity' });
  assert.equal(replies.length, 2);
  const receipt = JSON.parse(replies[1].result.content[0].text);
  const env = { AGENTKEY_HOME: home, PROOFLINE_REPOSITORY_VISIBILITY: 'private', PROOFLINE_RUN_ID: 'mcp-task-parity' };
  const cliReceipt = JSON.parse(execFileSync(process.execPath, [BIN, '--root', r, 'receipt', 'TASK-1', '--base', base, '--json'], {
    cwd: r,
    env: receiptEnv(env),
    encoding: 'utf8',
  }));
  assert.equal(receipt.level, 'L0');
  assert.equal(receipt.signed, false);
  assert.equal(receipt.exitCode, 0);
  assert.equal(receipt.predicate.task.id, 'TASK-1');
  assert.equal(receipt.predicate.base.gitCommit, base);
  assert.equal(receipt.predicate.tests.red_on_base.failed, true);
  assert.equal(receipt.predicate.tests.green_on_head.passed, true);
  assert.equal(receipt.predicate.scope.pass, true);
  assert.match(receipt.reason, /no agent role configured/);
  assert.deepEqual(comparableReceipt(receipt), comparableReceipt(cliReceipt));
  assert.notDeepEqual(receipt, receiptZeroConfig(r, { base }));
});
