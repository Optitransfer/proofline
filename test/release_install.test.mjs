import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');
const AGENTKEY = path.join(ROOT, 'node_modules', '@optitransfer', 'agentkey');

function run(command, args, options = {}) {
  return execFileSync(command, args, {
    encoding: 'utf8',
    timeout: 60_000,
    ...options,
  });
}

function pack(packageDir, destination, cwd = ROOT) {
  const name = run('npm', [
    'pack', packageDir, '--ignore-scripts', '--silent', '--pack-destination', destination,
  ], { cwd }).trim().split(/\r?\n/).at(-1);
  return path.join(destination, name);
}

function agentkeyTarball(destination) {
  return pack(AGENTKEY, destination);
}

function useLocalAgentkey(lockfile, tarball) {
  const lock = JSON.parse(fs.readFileSync(lockfile, 'utf8'));
  const entry = lock.packages['node_modules/@optitransfer/agentkey'];
  entry.resolved = `file:${tarball}`;
  entry.integrity = `sha512-${crypto.createHash('sha512').update(fs.readFileSync(tarball)).digest('base64')}`;
  fs.writeFileSync(lockfile, `${JSON.stringify(lock, null, 2)}\n`);
}

test('npm ci --omit=dev installs and loads the production agentkey dependency offline', (t) => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'pl-production-install-'));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const install = path.join(temp, 'install');
  const tarballs = path.join(temp, 'tarballs');
  fs.mkdirSync(install);
  fs.mkdirSync(tarballs);
  fs.copyFileSync(path.join(ROOT, 'package.json'), path.join(install, 'package.json'));
  fs.copyFileSync(path.join(ROOT, 'package-lock.json'), path.join(install, 'package-lock.json'));
  useLocalAgentkey(path.join(install, 'package-lock.json'), agentkeyTarball(tarballs));

  run('npm', [
    'ci', '--omit=dev', '--ignore-scripts', '--offline', '--no-audit', '--no-fund',
    '--cache', path.join(temp, 'empty-npm-cache'),
  ], { cwd: install });

  assert.equal(fs.existsSync(path.join(install, 'node_modules', '@optitransfer', 'agentkey')), true);
  assert.equal(fs.existsSync(path.join(install, 'node_modules', 'hivevault')), false);
  const loaded = run(process.execPath, [
    '--input-type=module', '-e',
    "const key = await import('@optitransfer/agentkey'); if (typeof key.signDSSE !== 'function' || typeof key.verifyDSSE !== 'function') process.exit(1); console.log('agentkey loaded');",
  ], { cwd: install });
  assert.equal(loaded, 'agentkey loaded\n');
});

test('the packed tarball runs the documented setup/task/approve/next first-run path', (t) => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'pl-release-smoke-'));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const tarballs = path.join(temp, 'tarballs');
  const repo = path.join(temp, 'repo');
  const home = path.join(temp, 'home');
  const keyHome = path.join(temp, 'owner-key');
  fs.mkdirSync(tarballs);
  fs.mkdirSync(repo);
  fs.mkdirSync(home);
  fs.mkdirSync(keyHome);
  const prooflineTarball = pack(ROOT, tarballs);
  const keyTarball = agentkeyTarball(tarballs);
  const env = {
    ...process.env,
    HOME: home,
    AGENTKEY_HOME: keyHome,
    npm_config_cache: path.join(temp, 'empty-npm-cache'),
  };

  run('npm', ['init', '-y'], { cwd: repo, env });
  run('npm', [
    'install', '--omit=dev', '--ignore-scripts', '--offline', '--no-audit', '--no-fund',
    prooflineTarball, keyTarball,
  ], { cwd: repo, env });
  env.PATH = `${path.join(repo, 'node_modules', '.bin')}${path.delimiter}${process.env.PATH}`;
  const cli = path.join(repo, 'node_modules', '.bin', 'proofline');
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(run(cli, ['--version'], { cwd: repo, env }), `${pkg.version}\n`);

  run('git', ['init', '-q', '-b', 'main'], { cwd: repo, env });
  fs.writeFileSync(path.join(repo, '.gitignore'), 'node_modules/\n');
  run('git', ['add', '.gitignore', 'package.json', 'package-lock.json'], { cwd: repo, env });
  run('git', ['-c', 'user.name=Release Test', '-c', 'user.email=release@example.invalid', 'commit', '-q', '-m', 'initial package'], { cwd: repo, env });
  const setup = run(cli, ['setup'], { cwd: repo, env });
  assert.match(setup, /hooks installed\nproofline task\n$/);

  const words = 'Add a greeting function';
  const proposal = run(cli, ['task', words], { cwd: repo, env });
  const hash = proposal.trim().split(/\r?\n/)[0];
  assert.match(hash, /^[0-9a-f]{64}$/);
  const approval = run(cli, ['contract', 'approve', hash], { cwd: repo, env, input: 'y\n' });
  assert.match(approval, new RegExp(`applied ${hash}`));
  run(cli, ['contract', 'sign'], { cwd: repo, env });
  const next = run(cli, ['next'], { cwd: repo, env });
  assert.match(next, /TASK: Add a greeting function/);
  assert.equal(fs.readFileSync(path.join(repo, '.proofline', 'active'), 'utf8').trim(), 'TASK');

  const contract = JSON.parse(fs.readFileSync(path.join(repo, 'proofline.json'), 'utf8'));
  const redGreen = contract.tasks[0].criteria.find((criterion) => criterion.verifier.type === 'test_red_green');
  assert.equal(redGreen.verifier.test_file, 'test/change.test.mjs');
  assert.match(next, /test\/change\.test\.mjs/);
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  const goldenPath = readme.match(/## Golden path[\s\S]*?```bash\n([\s\S]*?)```/)?.[1] || '';
  const commands = ['proofline setup', 'proofline task', 'proofline contract approve', 'proofline contract sign', 'proofline next'];
  const positions = commands.map((command) => goldenPath.indexOf(command));
  assert.ok(positions.every((position) => position >= 0), `documented first-run commands: ${goldenPath}`);
  assert.deepEqual(positions, [...positions].sort((a, b) => a - b), 'the first-run path must approve and sign before next');
  assert.match(readme, /writes a generic feature proposal/, 'the README must disclose the generic scaffold that the smoke test actually received');
});
