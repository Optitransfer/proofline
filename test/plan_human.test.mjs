// Human in the loop: a scope file becomes a proposal; proofline.json changes only when the owner approves.
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import { setupUser, cleanup, SCOPE } from './plan_helpers.mjs';

test('plan --by human turns a scope file into a proposal hash with the owner steps, and leaves the contract unchanged', () => {
  const u = setupUser();
  try {
    u.write('docs/scopes/greeter.scope.json', JSON.stringify(SCOPE, null, 2));
    const contract = u.read('proofline.json');
    const r = u.pl(['plan', '--by', 'human', 'docs/scopes/greeter.scope.json']);
    assert.equal(r.status, 0, r.stderr + r.stdout);
    const hash = r.stdout.split('\n')[0].trim();
    assert.match(hash, /^[0-9a-f]{64}$/);
    assert.match(r.stdout, /tasks: GR-01, GR-02/);
    assert.ok(r.stdout.includes(`proofline contract approve ${hash}`));
    assert.match(r.stdout, /proofline contract sign/);
    assert.match(r.stdout, /proofline handoff/);
    assert.equal(u.read('proofline.json'), contract, 'plan must not change proofline.json');
    const proposal = JSON.parse(fs.readFileSync(path.join(u.root, '.proofline', 'proposals', hash), 'utf8'));
    assert.deepEqual(proposal.tasks.map((t) => t.id), ['GR-01', 'GR-02']);
    const approve = u.pl(['contract', 'approve', hash], 'y\n');
    assert.equal(approve.status, 0, approve.stderr);
    assert.deepEqual(JSON.parse(u.read('proofline.json')).tasks.map((t) => t.id), ['GR-01', 'GR-02']);
    const bad = u.pl(['plan', '--by', 'human', 'docs/scopes/missing.json']);
    assert.notEqual(bad.status, 0);
    assert.match(bad.stderr, /Next step: fix docs\/scopes\/missing.json/);
  } finally { cleanup(u); }
});
