// #17: a gate with nothing changed since its base must never PASS; a root commit can be gated against git's empty tree.
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../src/index.mjs';
import { repo, write, addTask, commitAll, sh } from './helpers.mjs';

test('nothing changed since a pinned base: verify and gate are BLOCKED with the reason, never PASS', () => {
  const r = repo();
  addTask(r, { id: 'T', title: 't', criteria: [{ verifier: { type: 'command', cmd: 'true', expect_exit: 0 } }, { verifier: { type: 'scope' } }] });
  commitAll(r, 'contract');
  const head = sh(r, 'rev-parse', 'HEAD');
  const v = P.E.verifyTask(r, 'T', { base: head });
  assert.equal(v.decision, 'BLOCKED', JSON.stringify(v.blocked));
  assert.match(v.blocked.join('\n'), /nothing changed since the base/);
  const g = P.E.gate(r, 'T', { base: head, skipTypes: ['pushed'] });
  assert.equal(g.decision, 'BLOCKED');
});

test('a change on top of the base still verifies as before', () => {
  const r = repo();
  addTask(r, { id: 'T', title: 't', scope: ['src/**'], criteria: [{ verifier: { type: 'command', cmd: 'true', expect_exit: 0 } }, { verifier: { type: 'scope' } }] });
  commitAll(r, 'contract');
  const head = sh(r, 'rev-parse', 'HEAD');
  write(r, { 'src/a.mjs': 'export const a = 1;\n' });
  const v = P.E.verifyTask(r, 'T', { base: head });
  assert.equal(v.decision, 'PASS', JSON.stringify(v.blocked) + JSON.stringify(v.failing));
});

test('--base EMPTY gates a root commit as a whole: the scope sees every file and red-green runs against nothing', () => {
  const r = repo();
  addTask(r, { id: 'B', title: 'bootstrap', scope: ['src/**', 'test/**', 'package.json', 'proofline.json', '.gitignore'], criteria: [
    { verifier: { type: 'test_red_green', test_file: 'test/a.test.mjs', cmd: 'node --test {test}' } },
    { verifier: { type: 'scope' } },
  ] });
  write(r, {
    'src/a.mjs': 'export const a = 1;\n',
    'test/a.test.mjs': "import test from 'node:test'; import assert from 'node:assert';\ntest('a', async () => { const { a } = await import('../src/a.mjs'); assert.equal(a, 1); });\n",
  });
  commitAll(r, 'everything');
  const v = P.E.verifyTask(r, 'B', { base: 'EMPTY' });
  const scope = v.results.find((x) => x.type === 'scope');
  assert.match(scope.detail, /changed files/);
  assert.ok(v.changed.includes('src/a.mjs'), v.changed.join(','));
  const rg = v.results.find((x) => x.type === 'test_red_green');
  assert.equal(rg.status, 'pass', rg.detail);
  assert.doesNotMatch(v.blocked.join('\n'), /nothing changed since the base/);
});
