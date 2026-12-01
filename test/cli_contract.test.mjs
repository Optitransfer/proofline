import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { makeTask, skeleton } from '../src/contract.mjs';

const BIN = path.resolve(import.meta.dirname, '..', 'bin', 'proofline.mjs');
const git = (cwd, args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

function cli(root, args) {
  const env = { ...process.env };
  delete env.PROOFLINE_AGENT_ROLE;
  return spawnSync(process.execPath, [BIN, ...args, '--root', root, '--json'], { cwd: root, env, encoding: 'utf8' });
}

function taskRepo() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pl-cli-contract-'));
  git(root, ['init', '-q', '-b', 'main']);
  git(root, ['config', 'user.email', 'cli@example.test']);
  git(root, ['config', 'user.name', 'cli fixture']);
  fs.writeFileSync(path.join(root, 'package.json'), '{ "type": "module" }\n');
  const contract = skeleton('cli-contract');
  contract.tasks = [makeTask({
    id: 'T', title: 'Isolation option', scope: ['**'],
    criteria: [{ id: 'T-AC01', statement: 'command', verifier: { type: 'command', cmd: 'true', expect_exit: 0 } }],
  })];
  fs.writeFileSync(path.join(root, 'proofline.json'), JSON.stringify(contract, null, 2) + '\n');
  git(root, ['add', '-A']);
  git(root, ['commit', '-q', '-m', 'base']);
  const base = git(root, ['rev-parse', 'HEAD']);
  git(root, ['commit', '-q', '--allow-empty', '-m', 'work']);
  return { root, base };
}

test('verify, gate, and receipt accept --isolated as a boolean switch and forward it', (t) => {
  const fixture = taskRepo();
  t.after(() => fs.rmSync(fixture.root, { recursive: true, force: true }));
  for (const command of ['verify', 'gate']) {
    const run = cli(fixture.root, [command, '--isolated', 'T', '--base', fixture.base]);
    assert.equal(run.status, 2, `${command}: ${run.stderr}`);
    const output = JSON.parse(run.stdout);
    assert.equal(output.decision, 'BLOCKED');
    assert.match(output.blocked.join('\n'), /env\.image/);
    assert.equal(output.isolated, false);
  }
  const receipt = cli(fixture.root, ['receipt', '--isolated', 'T', '--base', fixture.base]);
  assert.equal(receipt.status, 2, receipt.stderr);
  const output = JSON.parse(receipt.stdout);
  assert.equal(output.exitCode, 2);
  assert.equal(output.predicate.decision, 'BLOCKED');
  assert.match(output.predicate.reason || '', /no agent role|isolated|env\.image/i);
  assert.match(output.envelope.payload, /.+/);
  const predicate = JSON.parse(Buffer.from(output.envelope.payload, 'base64')).predicate;
  assert.match(predicate.isolation.env_digest || 'env.image is required for --isolated', /env\.image/);
});

test('zero-config receipt with every inferred suite blocked exits 2 without a task', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pl-cli-zero-blocked-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  git(root, ['init', '-q', '-b', 'main']);
  git(root, ['config', 'user.email', 'cli@example.test']);
  git(root, ['config', 'user.name', 'cli fixture']);
  fs.writeFileSync(path.join(root, 'build.gradle'), '// no inferred test command\n');
  git(root, ['add', 'build.gradle']);
  git(root, ['commit', '-q', '-m', 'base']);
  const base = git(root, ['rev-parse', 'HEAD']);
  const run = cli(root, ['receipt', '--base', base]);
  assert.equal(run.status, 2, run.stderr);
  const output = JSON.parse(run.stdout);
  assert.equal(output.level, 'L0');
  assert.equal(output.exitCode, 2);
  assert.equal(output.reason, 'nothing ran');
  assert.ok(output.suites.length > 0);
  assert.ok(output.suites.every((suite) => suite.status === 'blocked' && suite.ran === false));
});
