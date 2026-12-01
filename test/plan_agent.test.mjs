// Inference: the agent gets a planning brief and proposes over MCP; it can never write the contract or its signature.
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import { setupUser, cleanup, mcp, SCOPE } from './plan_helpers.mjs';

test('plan --by agent gives the owner words, the scope schema and the stop-until-signed rule', () => {
  const u = setupUser();
  try {
    const r = u.pl(['plan', '--by', 'agent', 'build a greeter with a shout mode']);
    assert.equal(r.status, 0, r.stderr);
    for (const want of [/build a greeter with a shout mode/, /proofline-scope\/1/, /STOP/, /Never run them yourself/, /proofline handoff/]) assert.match(r.stdout, want);
    assert.equal(fs.readFileSync(path.join(u.root, '.proofline', 'plan-brief.md'), 'utf8').trimEnd(), r.stdout.trimEnd());
  } finally { cleanup(u); }
});

test('MCP plan_brief and contract_propose: the agent proposes, nothing is applied or signed', () => {
  const u = setupUser();
  try {
    u.write('docs/scopes/greeter.scope.json', JSON.stringify(SCOPE, null, 2));
    const contract = u.read('proofline.json');
    const sigBefore = fs.existsSync(path.join(u.root, 'proofline.json.sig')) ? u.read('proofline.json.sig') : null;
    const [list, brief, propose] = mcp(u, [
      { method: 'tools/list' },
      { method: 'tools/call', params: { name: 'plan_brief', arguments: { request: 'build a greeter' } } },
      { method: 'tools/call', params: { name: 'contract_propose', arguments: { scope_file: 'docs/scopes/greeter.scope.json' } } },
    ]);
    const names = list.result.tools.map((t) => t.name);
    assert.ok(names.includes('plan_brief') && names.includes('contract_propose'));
    assert.equal(brief.result.isError, false);
    assert.match(brief.result.content[0].text, /build a greeter[\s\S]*proofline-scope\/1[\s\S]*STOP/);
    assert.equal(propose.result.isError, false, propose.result.content[0].text);
    const hash = propose.result.content[0].text.split('\n')[0];
    assert.match(hash, /^[0-9a-f]{64}$/);
    assert.ok(fs.existsSync(path.join(u.root, '.proofline', 'proposals', hash)));
    assert.equal(u.read('proofline.json'), contract, 'contract_propose must not apply the proposal');
    const sigAfter = fs.existsSync(path.join(u.root, 'proofline.json.sig')) ? u.read('proofline.json.sig') : null;
    assert.equal(sigAfter, sigBefore, 'contract_propose must not sign');
  } finally { cleanup(u); }
});
