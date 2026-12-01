// handoff: BLOCKED until the owner's signature verifies against guard/owner.pub, however the plan was made.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import assert from 'node:assert/strict';
import { setupUser, cleanup, SCOPE } from './plan_helpers.mjs';

test('handoff is BLOCKED unapproved, unsigned, or signed by another key, and kicks off once the owner signs', () => {
  const u = setupUser();
  try {
    // An agent-planned proposal, not yet approved: the contract is not owner-signed.
    u.write('docs/scopes/greeter.scope.json', JSON.stringify(SCOPE, null, 2));
    const hash = u.pl(['plan', '--by', 'human', 'docs/scopes/greeter.scope.json']).stdout.split('\n')[0].trim();
    let h = u.pl(['handoff']);
    assert.equal(h.status, 2, h.stdout);
    assert.match(h.stdout, /BLOCKED: the contract is not owner-signed/);

    // Approved but unsigned.
    assert.equal(u.pl(['contract', 'approve', hash], 'y\n').status, 0);
    h = u.pl(['handoff']);
    assert.equal(h.status, 2, h.stdout);
    assert.match(h.stdout, /BLOCKED/);

    // Signed with a key that is not the pinned owner key (an agent's own key).
    const other = path.join(u.base, 'agent-keys');
    const init = spawnSync('agentkey', ['init', 'owner'], { cwd: u.root, env: { ...u.env, AGENTKEY_HOME: other }, encoding: 'utf8' });
    assert.equal(init.status, 0, init.stderr);
    assert.equal(u.pl(['contract', 'sign'], undefined, { AGENTKEY_HOME: other }).status, 0);
    h = u.pl(['handoff']);
    assert.equal(h.status, 2, h.stdout);
    assert.match(h.stdout, /BLOCKED: the contract is not owner-signed: signature does not verify against guard\/owner\.pub/);

    // The owner signs: the agent may start.
    assert.equal(u.pl(['contract', 'sign']).status, 0);
    h = u.pl(['handoff']);
    assert.equal(h.status, 0, h.stdout);
    assert.match(h.stdout, /HANDOFF: the contract is owner-signed/);
    assert.match(h.stdout, /Open tasks: GR-01, GR-02/);
    assert.match(h.stdout, /proofline next/);
  } finally { cleanup(u); }
});

test('setup --agent claude-code writes .mcp.json and AGENTS.md when absent and never overwrites them', () => {
  const fresh = setupUser({ agent: 'claude-code' });
  try {
    const m = JSON.parse(fresh.read('.mcp.json'));
    assert.deepEqual(m.mcpServers.proofline, { command: 'npx', args: ['proofline', 'mcp'] });
    assert.match(fresh.read('AGENTS.md'), /## Planning[\s\S]*## Loop/);
    assert.match(fs.readFileSync(path.join(fresh.base, 'home', '.claude', 'settings.json'), 'utf8'), /proofline/);
  } finally { cleanup(fresh); }

  const mine = setupUser();
  try {
    mine.write('AGENTS.md', '# my own agent rules\n');
    mine.write('.mcp.json', '{"mcpServers":{"other":{"command":"x"}}}\n');
    const r = mine.pl(['setup', '--agent', 'claude-code']);
    assert.equal(r.status, 0, r.stderr + r.stdout);
    assert.equal(mine.read('AGENTS.md'), '# my own agent rules\n');
    assert.equal(mine.read('.mcp.json'), '{"mcpServers":{"other":{"command":"x"}}}\n');
  } finally { cleanup(mine); }
});

test('agent-planned journey: the first task after the handoff holds only its own work, and the plan keeps its owner rules', () => {
  const u = setupUser({ agent: 'claude-code' });
  try {
    // An existing project; the user then installs Proofline (package.json and the lockfile change).
    u.sh('git', ['add', 'package.json']); u.sh('git', ['commit', '-q', '-m', 'project']);
    const pkg = JSON.parse(u.read('package.json'));
    u.write('package.json', JSON.stringify({ ...pkg, devDependencies: { '@optitransfer/proofline': '^0.2.0', '@optitransfer/agentkey': '^0.1.1' } }, null, 2) + '\n');
    u.write('package-lock.json', '{"name":"app","lockfileVersion":3}\n');
    // The agent plans from a brief and proposes; the owner approves, signs and hands off.
    assert.equal(u.pl(['plan', '--by', 'agent', 'a greeter']).status, 0);
    u.write('docs/scopes/greeter.scope.json', JSON.stringify({ ...SCOPE, owner_rules: ['Greetings end with an exclamation mark.'] }, null, 2));
    const hash = u.pl(['plan', '--by', 'human', 'docs/scopes/greeter.scope.json']).stdout.split('\n')[0].trim();
    assert.equal(u.pl(['contract', 'approve', hash], 'y\n').status, 0);
    assert.ok(JSON.parse(u.read('proofline.json')).owner_rules.includes('Greetings end with an exclamation mark.'));
    assert.equal(u.pl(['contract', 'sign']).status, 0);
    assert.equal(u.pl(['handoff']).status, 0);
    const next = u.pl(['next']);
    assert.equal(next.status, 0, next.stderr);
    // The agent's work for GR-01, and nothing else, is what the gate sees.
    u.write('src/greet.mjs', 'export const greet = (n) => `Hello, ${n}!`;\n');
    u.write('test/greet.test.mjs', 'import test from "node:test"; import assert from "node:assert";\ntest("greet", async () => { const { greet } = await import("../src/greet.mjs"); assert.equal(greet("Ana"), "Hello, Ana!"); });\n');
    const v = u.pl(['verify', 'GR-01']);
    assert.match(v.stdout, /PASS {2}GR-01-AC\d+ \[scope\]/, v.stdout);
    assert.match(v.stdout, /DECISION: PASS/, v.stdout);
    // Handback: with every task verified, handoff reports done to the owner.
    const back = u.pl(['handoff']);
    assert.equal(back.status, 0);
    assert.match(back.stdout, /^HANDOFF|^DONE/m);
  } finally { cleanup(u); }
});

test('next never takes the user\'s own edits to AGENTS.md or .gitignore into the setup commit', () => {
  const u = setupUser();
  try {
    u.write('AGENTS.md', '# team rules\n');
    u.sh('git', ['add', '-A']); u.sh('git', ['commit', '-q', '-m', 'project with setup']);
    u.write('docs/scopes/greeter.scope.json', JSON.stringify(SCOPE, null, 2));
    const hash = u.pl(['plan', '--by', 'human', 'docs/scopes/greeter.scope.json']).stdout.split('\n')[0].trim();
    assert.equal(u.pl(['contract', 'approve', hash], 'y\n').status, 0);
    assert.equal(u.pl(['contract', 'sign']).status, 0);
    // Task work in progress: the user edits their own AGENTS.md and .gitignore.
    u.write('AGENTS.md', '# team rules\n\n## New rule\nAlways pair.\n');
    u.write('.gitignore', u.read('.gitignore') + 'dist/\n');
    assert.equal(u.pl(['next']).status, 0);
    const setup = u.sh('git', ['show', '--name-only', '--format=%s', 'HEAD']).stdout;
    assert.match(setup, /^Add Proofline/);
    assert.doesNotMatch(setup, /AGENTS\.md|\.gitignore/, setup);
    assert.match(u.sh('git', ['status', '--porcelain']).stdout, /AGENTS\.md[\s\S]*|\.gitignore/);
  } finally { cleanup(u); }
});
