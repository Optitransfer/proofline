import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import test from 'node:test';
import { generate, load, verifyDSSE } from '@optitransfer/agentkey';
import { verifyReceipt } from '../src/verify-receipt.mjs';
import { makeTask, skeleton } from '../src/contract.mjs';

const BIN = path.resolve(import.meta.dirname, '..', 'bin', 'proofline.mjs');
const remote = 'https://github.com/example/receipt-fixture.git';
const git = (cwd, args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pl-receipt-'));
  git(root, ['init', '-q', '-b', 'main']);
  git(root, ['config', 'user.name', 'receipt fixture']);
  git(root, ['config', 'user.email', 'receipt@example.test']);
  fs.mkdirSync(path.join(root, 'src'), { recursive: true });
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ type: 'module', scripts: { test: 'node --test' } }) + '\n');
  fs.writeFileSync(path.join(root, '.gitignore'), '.proofline/\n');
  fs.writeFileSync(path.join(root, 'src', 'answer.mjs'), 'export const answer = () => 0;\n');
  const contract = skeleton('receipt-fixture');
  contract.tasks = [makeTask({
    id: 'TASK-1',
    title: 'Return the accepted answer',
    scope: ['src/**', 'test/**'],
    criteria: [
      { id: 'TASK-1-AC01', statement: 'the test fails on base and passes now', verifier: { type: 'test_red_green', test_file: 'test/answer.test.mjs', cmd: 'node --test {test}' } },
      { id: 'TASK-1-AC02', statement: 'the suite passes', verifier: { type: 'command', cmd: 'npm test' } },
      { id: 'TASK-1-AC03', statement: 'changes stay in scope', verifier: { type: 'scope' } },
    ],
  })];
  fs.writeFileSync(path.join(root, 'proofline.json'), JSON.stringify(contract, null, 2) + '\n');
  git(root, ['add', '.gitignore', 'package.json', 'proofline.json', 'src/answer.mjs']);
  git(root, ['commit', '-q', '-m', 'fixture base']);
  const base = git(root, ['rev-parse', 'HEAD']);
  git(root, ['remote', 'add', 'origin', remote]);
  fs.writeFileSync(path.join(root, 'src', 'answer.mjs'), 'export const answer = () => 42;\n');
  fs.mkdirSync(path.join(root, 'test'), { recursive: true });
  fs.writeFileSync(path.join(root, 'test', 'answer.test.mjs'), [
    "import assert from 'node:assert/strict';",
    "import test from 'node:test';",
    "import { answer } from '../src/answer.mjs';",
    "test('answer is accepted', () => assert.equal(answer(), 42));",
    '',
  ].join('\n'));
  git(root, ['add', 'src/answer.mjs', 'test/answer.test.mjs']);
  git(root, ['commit', '-q', '-m', 'TASK-1 implement accepted answer']);
  return { root, base };
}

function runReceipt(root, base, env, args = []) {
  return spawnSync(process.execPath, [BIN, 'receipt', 'TASK-1', '--root', root, '--base', base, '--json', ...args], {
    cwd: root,
    env,
    encoding: 'utf8',
  });
}

test('receipt command signs a contract check with bound evidence and a public subject', async (t) => {
  const { root, base } = fixture();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'pl-agentkey-home-'));
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pl-receipt-out-'));
  const trust = fs.mkdtempSync(path.join(os.tmpdir(), 'pl-trusted-keys-'));
  t.after(() => {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(home, { recursive: true, force: true });
    fs.rmSync(outputDir, { recursive: true, force: true });
    fs.rmSync(trust, { recursive: true, force: true });
  });
  const env = { ...process.env, AGENTKEY_HOME: home, GITHUB_RUN_ID: 'fixture-run', PROOFLINE_REPOSITORY_VISIBILITY: 'public' };
  delete env.PROOFLINE_AGENT_ROLE;
  generate('test-role', { env });
  const signer = load('test-role', { env });
  const outputPath = path.join(outputDir, 'receipt.json');
  const run = runReceipt(root, base, env, ['--role', 'test-role', '--out', outputPath]);
  assert.equal(run.status, 0, run.stderr);
  const output = JSON.parse(run.stdout);
  assert.equal(output.exitCode, 0);
  assert.equal(output.signed, true);
  assert.equal(output.path, outputPath);
  assert.equal(fs.existsSync(outputPath), true);

  const envelope = JSON.parse(fs.readFileSync(outputPath, 'utf8'));
  const signed = verifyDSSE(envelope, [signer.publicKey]);
  assert.equal(signed.ok, true);
  const statement = JSON.parse(signed.payload.toString('utf8'));
  assert.equal(statement.predicateType, 'https://proofline.dev/receipt/v1');
  assert.equal(statement.subject[0].name, `git+${remote}@${output.predicate.head.gitCommit}`);
  assert.equal(statement.subject[0].digest.gitCommit, output.predicate.head.gitCommit);
  assert.equal(statement.subject[0].digest.gitTree, output.predicate.head.gitTree);
  assert.equal(output.predicate.base.gitCommit, base);
  assert.equal(output.predicate.task.id, 'TASK-1');
  assert.equal(output.predicate.tests.red_on_base.ran, true);
  assert.equal(output.predicate.tests.red_on_base.failed, true);
  assert.equal(output.predicate.tests.green_on_head.ran, true);
  assert.equal(output.predicate.tests.green_on_head.passed, true);
  assert.equal(output.predicate.suite.command, 'npm test');
  assert.equal(output.predicate.suite.exit, 0);
  assert.ok(output.predicate.suite.count > 0);
  assert.ok(output.predicate.suite.duration_ms >= 0);
  assert.deepEqual(output.predicate.scope.allowed, ['src/**', 'test/**']);
  assert.equal(output.predicate.scope.pass, true);
  assert.equal(output.predicate.forbidden.pass, true);
  assert.equal(output.predicate.claims.ran, false);
  assert.equal(output.predicate.claims.reconciled, null);
  assert.equal(output.predicate.agent.role, 'test-role');
  assert.equal(output.predicate.agent.kid, signer.kid);
  assert.equal(output.predicate.agent.run_id, 'fixture-run');

  fs.copyFileSync(path.join(home, 'keys', 'test-role.pub'), path.join(trust, `${signer.kid}.pem`));
  const verified = await verifyReceipt(outputPath, { keys: trust, root });
  assert.equal(verified.exitCode, 0, verified.message);

  const recomputed = await verifyReceipt(outputPath, { keys: trust, root, recompute: true, base });
  assert.equal(recomputed.exitCode, 0, recomputed.message);
  git(root, ['commit', '-q', '--allow-empty', '-m', 'same tree, different commit']);
  const treeOnly = await verifyReceipt(outputPath, { keys: trust, root });
  assert.equal(treeOnly.exitCode, 2);
  assert.match(treeOnly.message, /tree matches but the commit differs/);
  const treeRecomputed = await verifyReceipt(outputPath, { keys: trust, root, recompute: true, base });
  assert.equal(treeRecomputed.exitCode, 0, treeRecomputed.message);
});

test('receipt without a configured role is unsigned L0 and preserves pass and fail exit statuses', (t) => {
  const { root, base } = fixture();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'pl-empty-agentkey-home-'));
  t.after(() => {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(home, { recursive: true, force: true });
  });
  const env = { ...process.env, AGENTKEY_HOME: home, PROOFLINE_REPOSITORY_VISIBILITY: 'private' };
  delete env.PROOFLINE_AGENT_ROLE;
  const outputPath = path.join(root, '.proofline', 'receipts', `${git(root, ['rev-parse', 'HEAD']).slice(0, 7)}.json`);
  const run = runReceipt(root, base, env);
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stderr, /unsigned|no role|key/i);
  const output = JSON.parse(run.stdout);
  assert.equal(output.exitCode, 0);
  assert.equal(output.level, 'L0');
  assert.equal(output.signed, false);
  assert.equal(output.path, outputPath);
  assert.equal(fs.existsSync(outputPath), true);
  assert.equal(output.envelope.signatures.length, 0);
  assert.equal(output.predicate.agent.role, null);
  assert.equal(output.predicate.base.gitCommit, base);
  const statement = JSON.parse(Buffer.from(output.envelope.payload, 'base64').toString('utf8'));
  assert.equal(statement.subject[0].name, output.predicate.head.gitCommit);
  assert.equal(output.predicate.repository.url, remote);

  fs.writeFileSync(path.join(root, 'src', 'answer.mjs'), 'export const answer = () => 0;\n');
  const failed = runReceipt(root, base, env);
  assert.equal(failed.status, 1, failed.stderr);
  assert.match(failed.stderr, /worktree is not clean/);
  assert.equal(JSON.parse(failed.stdout).level, 'L0');
  assert.equal(JSON.parse(failed.stdout).exitCode, 1);
});
