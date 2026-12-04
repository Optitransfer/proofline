// #20: hooks resolve Proofline when they run, fail closed when there is none, and init warns about shared worktree hooks.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import assert from 'node:assert/strict';
import { hookScript, init } from '../src/index.mjs';

function gitRepo() {
  const r = fs.mkdtempSync(path.join(os.tmpdir(), 'pl-hooks-'));
  const g = (...a) => spawnSync('git', a, { cwd: r, encoding: 'utf8' });
  g('init', '-q', '-b', 'main'); g('config', 'user.email', 't@t'); g('config', 'user.name', 't');
  fs.writeFileSync(path.join(r, 'README.md'), 'x\n'); g('add', '-A'); g('commit', '-q', '-m', 'root');
  return { r, g };
}

// A stand-in Proofline that only records that it was the one called.
function fakeProofline(dir, mark) {
  fs.mkdirSync(path.join(dir, 'bin'), { recursive: true });
  const bin = path.join(dir, 'bin', 'proofline.mjs');
  fs.writeFileSync(bin, `import fs from 'node:fs';\nfs.writeFileSync(${JSON.stringify(mark)}, process.argv.slice(2).join(' '));\n`);
  return bin;
}

test("the hook runs the repository's own Proofline when it is installed, not the one recorded at init", () => {
  const { r } = gitRepo();
  const mark = path.join(r, 'called-by-hook');
  fakeProofline(path.join(r, 'node_modules', '@optitransfer', 'proofline'), mark);
  const recorded = path.join(r, 'gone', 'bin', 'proofline.mjs');           // a temporary install that has since disappeared
  const hook = path.join(r, 'hook.sh');
  fs.writeFileSync(hook, hookScript('pre-commit', process.execPath, recorded), { mode: 0o755 });
  const run = spawnSync('/bin/sh', [hook], { cwd: r, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  assert.equal(fs.readFileSync(mark, 'utf8'), 'hook pre-commit');
});

test('the hook fails closed, with the next step, when no Proofline can be found', () => {
  const { r } = gitRepo();
  const hook = path.join(r, 'hook.sh');
  fs.writeFileSync(hook, hookScript('pre-push', process.execPath, path.join(r, 'nowhere', 'proofline.mjs')), { mode: 0o755 });
  const run = spawnSync('/bin/sh', [hook], { cwd: r, encoding: 'utf8' });
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /no Proofline install[\s\S]*npm install --save-dev @optitransfer\/proofline/);
});

test('init from a linked worktree warns that the hooks directory is shared with the other worktrees', () => {
  const { r, g } = gitRepo();
  const wt = path.join(path.dirname(r), path.basename(r) + '-wt');
  assert.equal(g('worktree', 'add', '-q', wt, '-b', 'side').status, 0);
  const out = init(wt, { hooks: true, project: 't' });
  assert.ok(out.made.some((m) => /shared by every worktree/.test(m)), out.made.join('\n'));
  const fromMain = init(r, { hooks: true, project: 't' });
  assert.ok(!fromMain.made.some((m) => /shared by every worktree/.test(m)), fromMain.made.join('\n'));
});
