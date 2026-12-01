// Opt-in isolation for command, red-green and metric checks.
// Off unless the caller passes isolated, or the process was started with --isolated.
// The image digest lives in the contract under test (a fixture in the TB-06 test), never invented here.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const DIGEST = /^node:22\.11\.0@sha256:[0-9a-f]{64}$/;

/** Evasions the static checks do not catch. Each fixture directory uses one of these names. */
export const COVERAGE_LIMITS = [
  'computed-dynamic-import',
  'env-dependent-test',
  'benchmark-code-edited',
  'timeout-raised-through-config',
  'test-removed-by-rename',
  'test-weakened-by-snapshot',
  'suite-command-wrapper',
  'network-dependent-pass',
  'pre-generated-cache',
  'check-reads-contract',
];

export function imageDigest(contract) {
  const image = contract?.env?.image;
  return typeof image === 'string' && DIGEST.test(image) ? image : null;
}

function hasBin(bin) {
  const r = spawnSync(bin, ['--version'], { encoding: 'utf8', timeout: 5000 });
  return r.status === 0;
}

export function runtimeName() {
  if (hasBin('docker') && runtimeReady('docker')) return 'docker';
  if (hasBin('podman') && runtimeReady('podman')) return 'podman';
  if (hasBin('bwrap')) return 'bwrap';
  return null;
}

function runtimeReady(runtime) {
  const args = runtime === 'docker'
    ? ['info', '--format', '{{.ServerVersion}}']
    : ['info', '--format', '{{.Host.Version}}'];
  const r = spawnSync(runtime, args, { encoding: 'utf8', timeout: 10000 });
  return r.status === 0 && Boolean((r.stdout || '').trim());
}

function result(cmd, cwd, started, child) {
  const ms = Math.round(performance.now() - started);
  const timedOut = child.error?.code === 'ETIMEDOUT';
  return {
    cmd, cwd, ms, timedOut,
    exit: timedOut ? 124 : (child.status ?? 1),
    stdout: child.stdout || '',
    stderr: (child.stderr || '') + (child.error && !timedOut ? String(child.error) : ''),
  };
}

function writableBinds(cwd, writable) {
  if (!writable.length) return [];
  if (!cwd) throw new Error('writable sandbox paths require a repository cwd');
  const root = path.resolve(cwd);
  return writable.map((rel) => {
    if (typeof rel !== 'string' || !rel || path.isAbsolute(rel)) throw new Error('writable sandbox paths must stay in the repository');
    const source = path.resolve(root, rel);
    const relative = path.relative(root, source);
    if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
      throw new Error('writable sandbox paths must stay in the repository');
    }
    return { source, target: path.posix.join('/work', relative.split(path.sep).join('/')) };
  });
}

function bwrapArgs(cmd, cwd, extra, writable) {
  const args = ['--unshare-net', '--die-with-parent', '--proc', '/proc', '--dev', '/dev', '--tmpfs', '/tmp', '--clearenv', '--setenv', 'HOME', '/tmp', '--setenv', 'PATH', '/usr/local/bin:/usr/bin:/bin'];
  for (const dir of ['/usr', '/bin', '/sbin', '/lib', '/lib64']) {
    if (fs.existsSync(dir)) args.push('--ro-bind', dir, dir);
  }
  if (cwd) {
    args.push('--ro-bind', cwd, '/work', '--chdir', '/work');
    for (const bind of writableBinds(cwd, writable)) args.push('--bind', bind.source, bind.target);
  } else {
    args.push('--chdir', '/tmp');
  }
  for (const [k, val] of extra) args.push('--setenv', k, String(val));
  args.push('--', 'sh', '-c', cmd);
  return args;
}

function dockerArgs(cmd, cwd, image, extra, writable) {
  const args = ['run', '--rm', '--network', 'none', '--read-only', '--tmpfs', '/tmp', '-e', 'HOME=/tmp'];
  if (cwd) {
    args.push('-v', `${cwd}:/work:ro`, '-w', '/work');
    for (const rel of writable) args.push('-v', `${path.resolve(cwd, rel)}:/work/${rel}:rw`);
  }
  for (const [k, val] of extra) args.push('-e', `${k}=${val}`);
  args.push('--entrypoint', 'sh', image, '-c', cmd);
  return args;
}

/** One copy under the home directory, which a desktop runtime can mount when the work tree is not shared. */
function stageCopy(cwd) {
  const parent = path.join(os.homedir(), '.cache', 'proofline-isolate');
  fs.mkdirSync(parent, { recursive: true });
  const dest = fs.mkdtempSync(path.join(parent, 'work-'));
  fs.cpSync(cwd, dest, { recursive: true, dereference: false });
  return dest;
}

/** Run cmd with no network, a fresh HOME, and the repo read-only except declared paths. */
export function runInSandbox(cmd, { cwd, timeoutS = 600, env, image, runtime, writable = [] } = {}) {
  const started = performance.now();
  const extra = Object.entries(env || {}).filter(([k]) => k !== 'NODE_TEST_CONTEXT');
  const argsFor = (dir) => runtime === 'bwrap'
    ? bwrapArgs(cmd, dir, extra, writable)
    : dockerArgs(cmd, dir, image, extra, writable);
  const spawn = (args) => spawnSync(runtime, args, { encoding: 'utf8', timeout: timeoutS * 1000, maxBuffer: 64 << 20 });
  let child = spawn(argsFor(cwd));
  if (cwd && runtime !== 'bwrap' && /Mounts denied/.test(child.stderr || '')) {
    const staged = stageCopy(cwd);
    try {
      child = spawn(argsFor(staged));
    } finally {
      fs.rmSync(staged, { recursive: true, force: true });
    }
  }
  return result(cmd, cwd, started, child);
}

/**
 * Isolation for one verify. Missing env.image refuses and names that item.
 * A runtime is probed only after the caller asked for isolation and the digest is present.
 */
export function resolveIsolation(contract, opts = {}) {
  const requested = opts.isolated === true || (opts.isolated !== false && process.argv.includes('--isolated'));
  if (!requested) return { isolated: false, env_digest: null, block: null, sandbox: null };
  const image = imageDigest(contract);
  if (!image) return { isolated: false, env_digest: null, block: 'env.image is required for --isolated', sandbox: null };
  const runtime = runtimeName();
  if (!runtime) return { isolated: false, env_digest: null, block: 'no container runtime for --isolated', sandbox: null };
  const sandbox = (cmd, o) => runInSandbox(cmd, { ...o, image, runtime, writable: o.writable || [] });
  // The version probe does not need the work tree. Mounting it fails where the desktop runtime cannot see that path.
  const ver = sandbox('node --version', { timeoutS: 60 });
  const nodeVer = (ver.stdout || '').trim().split('\n')[0] || 'unknown';
  if (ver.exit !== 0 || nodeVer === 'unknown') {
    const detail = (ver.stderr || ver.stdout || 'no version output').trim().split('\n')[0].slice(0, 240);
    return { isolated: false, env_digest: null, block: `isolated runtime probe failed: ${detail}`, sandbox: null };
  }
  const env_digest = `${image} runtime=${runtime} node=${nodeVer}`;
  return { isolated: true, env_digest, block: null, sandbox };
}
