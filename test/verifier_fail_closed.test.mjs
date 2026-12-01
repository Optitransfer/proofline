import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { changedFiles, diffHunks, verifiers } from '../src/checks.mjs';
import { hookPrePush } from '../src/index.mjs';
import { repo, write, addTask, commitBeforeBase, sh } from './helpers.mjs';

const completed = (overrides = {}) => ({ cmd: 'injected', exit: 0, stdout: '', stderr: '', ms: 1, timedOut: false, ...overrides });

test('command timeout fails closed even when expect_exit is 124', () => {
  const result = verifiers.command({ cmd: 'injected', expect_exit: 124 }, {
    root: process.cwd(),
    sandbox: () => completed({ exit: 124, timedOut: true }),
  });
  assert.equal(result.status, 'fail');
  assert.match(result.detail, /timed out/i);
  assert.equal(result.evidence.timedOut, true);
});

test('metric rejects nonzero benchmark exit even when JSON meets the threshold', () => {
  const measured = {};
  const result = verifiers.metric({ cmd: 'injected', key: 'latency', op: '<', value: 10 }, {
    root: process.cwd(),
    measured,
    machine: () => ({ load1: 0, cpus: 1 }),
    sandbox: () => completed({ exit: 1, stdout: '{"latency":1}\n' }),
  });
  assert.equal(result.status, 'error');
  assert.match(result.detail, /exit 1/);
  assert.deepEqual(measured, {});
});

function redGreenFixture() {
  const r = repo({ files: { 'src/value': 'slow\n' } });
  const base = sh(r, 'rev-parse', 'HEAD');
  write(r, {
    'src/value': 'fast\n',
    'test/value.test.mjs': "import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';\ntest('value is fast', () => assert.equal(fs.readFileSync('src/value', 'utf8').trim(), 'fast'));\n",
  });
  return { r, base, test_file: 'test/value.test.mjs' };
}

test('red-green base setup failure is inconclusive rather than valid red', () => {
  const { r, base, test_file } = redGreenFixture();
  const result = verifiers.test_red_green({ test_file, cmd: 'node --test {test}', setup: 'exit 9' }, { root: r, base });
  assert.equal(result.status, 'error');
  assert.match(result.detail, /setup.*exit 9/i);
  assert.equal(result.evidence.setup.exit, 9);
});

test('red-green base command timeout is inconclusive rather than valid red', () => {
  const { r, base, test_file } = redGreenFixture();
  const result = verifiers.test_red_green({ test_file, cmd: 'if grep -qx slow src/value; then sleep 1; fi', timeout_s: 0.05 }, { root: r, base });
  assert.equal(result.status, 'error');
  assert.match(result.detail, /base.*timed out/i);
  assert.equal(result.evidence.red.timedOut, true);
});

test('rename scope checks old and new paths using NUL-delimited parsing', () => {
  const oldPath = 'vendor/old\tname.mjs';
  const newPath = 'src/new\nname.mjs';
  const r = repo({ files: { [oldPath]: 'export const value = 1;\n' } });
  const base = sh(r, 'rev-parse', 'HEAD');
  fs.mkdirSync(path.join(r, 'src'), { recursive: true });
  sh(r, 'mv', '--', oldPath, newPath);
  const changed = changedFiles(r, base);
  assert.ok(changed.has(oldPath), 'old rename path is in scope evidence');
  assert.ok(changed.has(newPath), 'new rename path is in scope evidence');
  const result = verifiers.scope({}, { base, changed, task: { scope: { allow: ['src/**'] } } });
  assert.equal(result.status, 'fail');
  assert.deepEqual(result.evidence.outside, [oldPath]);
});

test('copy scope checks both source and destination paths', () => {
  const source = 'vendor/source.mjs';
  const destination = 'src/copied.mjs';
  const r = repo({ files: { [source]: 'export const value = 1;\n' } });
  const base = sh(r, 'rev-parse', 'HEAD');
  fs.mkdirSync(path.join(r, 'src'), { recursive: true });
  fs.copyFileSync(path.join(r, source), path.join(r, destination));
  sh(r, 'add', '--', destination);
  const changed = changedFiles(r, base);
  assert.ok(changed.has(source), 'copy source is in scope evidence');
  assert.ok(changed.has(destination), 'copy destination is in scope evidence');
  const result = verifiers.scope({}, { base, changed, task: { scope: { allow: ['src/**'] } } });
  assert.equal(result.status, 'fail');
  assert.deepEqual(result.evidence.outside, [source]);
});

test('git diff failures do not become empty changed-file or diff-hunk results', () => {
  const r = repo();
  assert.throws(() => changedFiles(r, 'not-a-real-base'), /git diff.*failed/i);
  assert.throws(() => diffHunks(r, 'not-a-real-base'), /git diff.*failed/i);
});

test('mixed named and unlabeled push stack refuses unlabeled commits without an active task', () => {
  const r = repo({ hooks: true });
  addTask(r, { id: 'T', title: 'task', criteria: [{ verifier: { type: 'command', cmd: 'true' } }] });
  commitBeforeBase(r);
  write(r, { 'src/named.mjs': 'export const named = true;\n' });
  sh(r, 'add', '-A');
  sh(r, 'commit', '-q', '-m', 'named work (T)');
  write(r, { 'src/unlabeled.mjs': 'export const unlabeled = true;\n' });
  sh(r, 'add', '-A');
  sh(r, 'commit', '-q', '-m', 'unlabeled work');
  const pushed = spawnSync('git', ['push', 'origin', 'HEAD:main'], { cwd: r, encoding: 'utf8' });
  assert.notEqual(pushed.status, 0, pushed.stderr);
  assert.match(pushed.stderr, /unlabeled commit/i);
  assert.match(pushed.stderr, /proofline next/);
});

test('pre-push rejects a passing gate whose final evidence head differs from the requested SHA', () => {
  const r = repo();
  addTask(r, { id: 'T', title: 'task', criteria: [{ verifier: { type: 'command', cmd: "git commit --allow-empty -m 'moved during gate'" } }] });
  commitBeforeBase(r);
  write(r, { 'src/work.mjs': 'export const work = true;\n' });
  sh(r, 'add', '-A');
  sh(r, 'commit', '-q', '-m', 'work (T)');
  const local = sh(r, 'rev-parse', 'HEAD');
  const remote = sh(r, 'rev-parse', 'origin/main');
  const line = `refs/heads/main ${local} refs/heads/main ${remote}`;
  const result = hookPrePush(r, { lines: [line], pushUrl: sh(r, 'remote', 'get-url', 'origin') });
  assert.equal(result.ok, false, result.msg);
  assert.match(result.msg, /evidence head .*requested SHA/i);
  assert.match(result.msg, new RegExp(local));
});

test('pre-push installs locked local dependencies needed by a fresh gate worktree', () => {
  const lock = {
    name: 'gate-fixture', version: '1.0.0', lockfileVersion: 3, requires: true,
    packages: {
      '': { name: 'gate-fixture', version: '1.0.0', dependencies: { 'local-gate-dep': 'file:vendor/local-gate-dep' } },
      'node_modules/local-gate-dep': { resolved: 'vendor/local-gate-dep', link: true },
      'vendor/local-gate-dep': { name: 'local-gate-dep', version: '1.0.0' },
    },
  };
  const r = repo({ files: {
    'package.json': '{"name":"gate-fixture","version":"1.0.0","type":"module","dependencies":{"local-gate-dep":"file:vendor/local-gate-dep"}}\n',
    'package-lock.json': JSON.stringify(lock, null, 2) + '\n',
    'vendor/local-gate-dep/package.json': '{"name":"local-gate-dep","version":"1.0.0","type":"module","exports":"./index.mjs"}\n',
    'vendor/local-gate-dep/index.mjs': 'export const answer = 42;\n',
  } });
  addTask(r, { id: 'T', title: 'task', criteria: [{ verifier: { type: 'command', cmd: "node --input-type=module -e \"import { answer } from 'local-gate-dep'; if (answer !== 42) process.exit(1)\"" } }] });
  commitBeforeBase(r);
  write(r, { 'src/work.mjs': 'export const work = true;\n' });
  sh(r, 'add', '-A');
  sh(r, 'commit', '-q', '-m', 'work (T)');
  const local = sh(r, 'rev-parse', 'HEAD');
  const remote = sh(r, 'rev-parse', 'origin/main');
  const line = `refs/heads/main ${local} refs/heads/main ${remote}`;
  assert.equal(fs.existsSync(path.join(r, 'node_modules')), false, 'fixture starts without installed dependencies');
  const result = hookPrePush(r, { lines: [line], pushUrl: sh(r, 'remote', 'get-url', 'origin') });
  assert.equal(result.ok, true, result.msg);
  assert.match(result.msg, new RegExp(`gated T at ${local}`));
  assert.equal(fs.existsSync(path.join(r, 'node_modules')), false, 'installation is confined to the temporary gate worktree');
});
