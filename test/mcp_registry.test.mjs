import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const server = JSON.parse(fs.readFileSync(new URL('../server.json', import.meta.url), 'utf8'));

test('MCP Registry metadata matches the package version and namespace', () => {
  assert.equal(pkg.mcpName, 'io.github.optitransfer/proofline');
  assert.equal(server.name, pkg.mcpName);
  assert.equal(server.version, pkg.version);
  assert.equal(server.packages.length, 1);
  assert.equal(server.packages[0].identifier, pkg.name);
  assert.equal(server.packages[0].version, pkg.version);
  assert.equal(server.packages[0].transport.type, 'stdio');
  assert.equal(server.packages[0].registryType, 'npm');
  assert.ok(pkg.files.includes('server.json'));
  assert.ok(server.description.length <= 100);
});
