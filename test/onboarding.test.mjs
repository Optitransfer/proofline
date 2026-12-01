// A new user follows the README golden path and reaches "the task is done" with no blocker:
// a fresh `npm init` project with no remote and no commit, and an existing repository with an origin,
// working on a feature branch that is merged afterwards. Real CLI, real hooks, real agentkey.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import assert from 'node:assert/strict';
import { BIN } from './helpers.mjs';

const BIN_DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', 'node_modules', '.bin');
const NV = '--no-' + 'verify';

function user() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pl-newuser-'));
  const env = {
    ...process.env, AGENTKEY_HOME: path.join(base, 'keys'), PATH: `${BIN_DIR}${path.delimiter}${process.env.PATH}`,
    GIT_AUTHOR_NAME: 'u', GIT_AUTHOR_EMAIL: 'u@example.com', GIT_COMMITTER_NAME: 'u', GIT_COMMITTER_EMAIL: 'u@example.com',
  };
  for (const k of ['PROOFLINE_AGENT_ROLE', 'GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE']) delete env[k];
  const root = path.join(base, 'app');
  fs.mkdirSync(root);
  const sh = (cmd, args, input) => spawnSync(cmd, args, { cwd: root, env, encoding: 'utf8', input });
  const pl = (...args) => sh(process.execPath, [BIN, ...args]);
  return { base, root, env, sh, pl, write: (f, s) => { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), s); } };
}

function npmInitPackage(u) {
  // What `npm init -y` writes, plus an installed dependency whose sources mention a hook bypass.
  u.write('package.json', JSON.stringify({ name: 'app', version: '1.0.0', scripts: { test: 'echo "Error: no test specified" && exit 1' } }, null, 2) + '\n');
  u.write('package-lock.json', '{"name":"app","lockfileVersion":3}\n');
  u.write('node_modules/some-dep/index.js', `// never run git commit ${NV}\n`);
}

function goldenPath(u) {
  const setup = u.pl('setup');
  assert.equal(setup.status, 0, setup.stderr + setup.stdout);
  const task = u.pl('task', 'Add a greeting function');
  assert.equal(task.status, 0, task.stderr);
  const hash = task.stdout.split('\n')[0].trim();
  const approve = u.sh(process.execPath, [BIN, 'contract', 'approve', hash], 'y\n');
  assert.equal(approve.status, 0, approve.stderr + approve.stdout);
  const sign = u.pl('contract', 'sign');
  assert.equal(sign.status, 0, sign.stderr);
  const next = u.pl('next');
  assert.equal(next.status, 0, next.stderr);
  u.write('src/greet.mjs', 'export const greet = (n) => `Hello, ${n}!`;\n');
  u.write('test/change.test.mjs', 'import test from "node:test"; import assert from "node:assert";\ntest("greet", async () => { const { greet } = await import("../src/greet.mjs"); assert.equal(greet("Ana"), "Hello, Ana!"); });\n');
  assert.equal(u.sh('git', ['add', '-A']).status, 0);
  const commit = u.sh('git', ['commit', '-m', 'TASK: add greet']);
  assert.equal(commit.status, 0, `first task commit refused:\n${commit.stderr}${commit.stdout}`);
  assert.equal(u.sh('git', ['ls-files', 'node_modules']).stdout.trim(), '', 'dependencies were committed');
  return { next };
}

test('fresh npm project, no remote, no commit: the golden path ends with the task verified', () => {
  const u = user();
  try {
    assert.equal(u.sh('git', ['init', '-q', '-b', 'main']).status, 0);
    npmInitPackage(u);
    const { next } = goldenPath(u);
    assert.doesNotMatch(next.stdout, /Pinned at start: HEAD\./, 'the base must be a commit, not the word HEAD');
    const v = u.pl('verify', 'TASK');
    assert.equal(v.status, 0, v.stdout);
    assert.match(v.stdout, /DECISION: PASS/);
  } finally { fs.rmSync(u.base, { recursive: true, force: true }); }
});

test('existing repository with an origin, feature branch: push is accepted and the task is done once merged', () => {
  const u = user();
  try {
    const origin = path.join(u.base, 'origin.git');
    assert.equal(spawnSync('git', ['init', '-q', '--bare', '-b', 'main', origin]).status, 0);
    assert.equal(u.sh('git', ['init', '-q', '-b', 'main']).status, 0);
    assert.equal(u.sh('git', ['remote', 'add', 'origin', origin]).status, 0);
    u.write('package.json', JSON.stringify({ name: 'app', version: '1.0.0', scripts: { test: 'node --test' } }, null, 2) + '\n');
    u.write('.gitignore', 'node_modules/\n');
    u.write('src/x.mjs', 'export const x = 1;\n');
    u.sh('git', ['add', '-A']); u.sh('git', ['commit', '-q', '-m', 'existing project']);
    assert.equal(u.sh('git', ['push', '-q', 'origin', 'main']).status, 0);
    u.sh('git', ['checkout', '-q', '-b', 'feature']);
    u.write('package-lock.json', '{"name":"app","lockfileVersion":3}\n');
    goldenPath(u);
    const push = u.sh('git', ['push', '-u', 'origin', 'feature']);
    assert.equal(push.status, 0, `feature branch push refused:\n${push.stderr}`);
    const before = u.pl('gate', 'TASK');
    assert.match(before.stdout, /merge it into main/);
    u.sh('git', ['checkout', '-q', 'main']);
    assert.equal(u.sh('git', ['merge', '-q', '--ff-only', 'feature']).status, 0);
    const pushMain = u.sh('git', ['push', 'origin', 'main']);
    assert.equal(pushMain.status, 0, pushMain.stderr);
    const head = u.sh('git', ['rev-parse', '--short', 'HEAD']).stdout.trim();
    const done = u.pl('gate', 'TASK', '--claims', `TASK | done | ${head} | test/change.test.mjs | - | -`);
    assert.equal(done.status, 0, done.stdout);
    assert.match(done.stdout, /The task is done/);
  } finally { fs.rmSync(u.base, { recursive: true, force: true }); }
});

test('no git identity configured: next still commits the setup and pins a clean base, and says how to set one', () => {
  const u = user();
  try {
    // As on a fresh Linux machine: git may not guess an identity, and none is configured.
    const noId = { GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'user.useConfigOnly', GIT_CONFIG_VALUE_0: 'true' };
    const env = { ...u.env, ...noId };
    for (const k of ['GIT_AUTHOR_NAME', 'GIT_AUTHOR_EMAIL', 'GIT_COMMITTER_NAME', 'GIT_COMMITTER_EMAIL', 'EMAIL']) delete env[k];
    const sh = (cmd, args, input) => spawnSync(cmd, args, { cwd: u.root, env, encoding: 'utf8', input });
    const pl = (...args) => sh(process.execPath, [BIN, ...args]);
    assert.equal(sh('git', ['init', '-q', '-b', 'main']).status, 0);
    npmInitPackage(u);
    assert.equal(pl('setup').status, 0);
    const hash = pl('task', 'Add a greeting function').stdout.split('\n')[0].trim();
    assert.equal(sh(process.execPath, [BIN, 'contract', 'approve', hash], 'y\n').status, 0);
    assert.equal(pl('contract', 'sign').status, 0);
    const next = pl('next');
    assert.equal(next.status, 0, next.stderr + next.stdout);
    assert.match(next.stdout, /committed as "Proofline"[\s\S]*git config user\.email/);
    assert.equal(sh('git', ['log', '-1', '--format=%an %s']).stdout.trim(), 'Proofline Add Proofline');
    assert.equal(sh('git', ['status', '--porcelain', '--', '.gitignore', 'proofline.json', 'proofline.json.sig', 'guard/owner.pub']).stdout, '');
  } finally { fs.rmSync(u.base, { recursive: true, force: true }); }
});
