// Public API used by the CLI and the MCP server.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as C from './contract.mjs';
import * as E from './engine.mjs';
import { record, readLog, verifyChain } from './evidence.mjs';
import { scanForbidden } from './forbidden.mjs';
import { spawnSync } from 'node:child_process';
import { git, readJson, approvalMarker, run, tail } from './util.mjs';
import { resolveBase } from './checks.mjs';

export { C, E };

export function findRoot(start = process.cwd()) {
  const r = git(['rev-parse', '--show-toplevel'], start);
  return r.ok ? r.out : start;
}

export function init(root, { hooks = true, project, approvals } = {}) {
  const made = [];
  if (!fs.existsSync(C.contractPath(root))) { C.save(root, C.skeleton(project || path.basename(root))); made.push('proofline.json'); }
  fs.mkdirSync(path.join(root, '.proofline'), { recursive: true });
  if (approvals !== undefined) {
    if (typeof approvals !== 'string' || !approvals.trim()) throw new Error('--approvals needs a directory');
    const cfg = path.join(root, '.proofline', 'config.json');
    let cur = {}; try { cur = JSON.parse(fs.readFileSync(cfg, 'utf8')); } catch { cur = {}; }
    cur.approvals = path.resolve(approvals);
    fs.writeFileSync(cfg, JSON.stringify(cur, null, 2) + '\n');
    made.push('.proofline/config.json');
  }
  const gi = path.join(root, '.gitignore');
  const cur = fs.existsSync(gi) ? fs.readFileSync(gi, 'utf8') : '';
  if (!/^\.proofline\/?$/m.test(cur)) { fs.appendFileSync(gi, (cur && !cur.endsWith('\n') ? '\n' : '') + '.proofline/\n'); made.push('.gitignore'); }
  // A Node project installs Proofline into node_modules/: ignore it, so `git add -A` never stages dependencies.
  const now = fs.readFileSync(gi, 'utf8');
  if (fs.existsSync(path.join(root, 'package.json')) && !/^\/?node_modules(\/|\/\*\*)?$/m.test(now)) {
    fs.appendFileSync(gi, (now && !now.endsWith('\n') ? '\n' : '') + 'node_modules/\n');
    if (!made.includes('.gitignore')) made.push('.gitignore');
  }
  if (hooks) made.push(...installHooks(root));
  record(root, 'init', { made });
  return { root, made };
}

const HOOK_MARK = '# installed by proofline';
export const PREV_SUFFIX = '.proofline-prev';

/**
 * The hook script. A hook that was there before init is kept as <hook>.proofline-prev and runs first,
 * with the same arguments and stdin; if it fails, its exit code stands and the gate does not run.
 * No bypass variable is read here, by design.
 */
export function hookScript(h, node = process.execPath, bin = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', 'bin', 'proofline.mjs')) {
  // Resolved when the hook runs (#20): the repository's own install first, then the one that ran init. Neither: refuse.
  const gate = `"$node" "$bin" hook ${h} "$@"`;
  return [
    '#!/bin/sh',
    `${HOOK_MARK}; there is no skip/bypass variable`,
    `node="${node}"`,
    'command -v "$node" >/dev/null 2>&1 || node="$(command -v node)"',
    'top="$(git rev-parse --show-toplevel 2>/dev/null)"',
    'bin=""',
    'if [ -n "$top" ] && [ -f "$top/node_modules/@optitransfer/proofline/bin/proofline.mjs" ]; then bin="$top/node_modules/@optitransfer/proofline/bin/proofline.mjs"',
    `elif [ -f "${bin}" ]; then bin="${bin}"; fi`,
    'if [ -z "$bin" ] || [ -z "$node" ]; then',
    `  echo "proofline ${h}: no Proofline install found for this repository (none in node_modules, and the one recorded at init is gone). Next step: npm install --save-dev @optitransfer/proofline" >&2`,
    '  exit 1',
    'fi',
    `# If a ${h} hook was here before init, it was kept as ${h}${PREV_SUFFIX}: it runs first, and its refusal stands.`,
    `prev="$(dirname "$0")/${h}${PREV_SUFFIX}"`,
    'if [ -x "$prev" ]; then',
    '  input="$(mktemp)" || exit 1',
    `  trap 'rm -f "$input"' EXIT`,
    '  cat > "$input"',
    `  "$prev" "$@" < "$input" || { rc=$?; echo "proofline: ${h}${PREV_SUFFIX} refused (exit $rc)" >&2; exit $rc; }`,
    `  ${gate} < "$input"`,
    '  exit $?',
    'fi',
    `exec ${gate}`,
    '',
  ].join('\n');
}

export function installHooks(root) {
  const hd = git(['rev-parse', '--git-path', 'hooks'], root);
  if (!hd.ok) return [];
  const dir = path.resolve(root, hd.out);
  fs.mkdirSync(dir, { recursive: true });
  const out = [];
  const gitDir = git(['rev-parse', '--absolute-git-dir'], root).out;
  const common = git(['rev-parse', '--git-common-dir'], root).out;
  const real = (x) => { try { return fs.realpathSync(x); } catch { return path.resolve(x); } };
  if (gitDir && common && real(path.resolve(root, common)) !== real(gitDir)) {
    out.push(`warning: the hooks in ${dir} are shared by every worktree of this repository; they run the repository's own Proofline (node_modules) when present`);
  }
  for (const h of ['pre-commit', 'pre-push']) {
    const f = path.join(dir, h), prev = f + PREV_SUFFIX;
    let cur = null; try { cur = fs.readFileSync(f, 'utf8'); } catch {}
    if (cur !== null && !cur.includes(HOOK_MARK)) {
      // Never lose a hook: if both slots are taken by foreign hooks, stop and let the owner merge them.
      if (fs.existsSync(prev)) throw new Error(`${f} and ${prev} both exist and neither is proofline's; merge them into one, then run init again`);
      fs.renameSync(f, prev);
      out.push(`hooks/${h}${PREV_SUFFIX} (the existing ${h} hook, kept; it runs before the proofline gate)`);
    }
    fs.writeFileSync(f, hookScript(h), { mode: 0o755 });
    fs.chmodSync(f, 0o755);
    out.push(`hooks/${h}`);
  }
  return out;
}

export function contractCreate(root, spec) {
  const c = C.load(root);
  if (c.tasks.some((t) => t.id === spec.id)) throw new Error(`task ${spec.id} exists; contracts are amended by the owner, not overwritten`);
  const t = C.makeTask(spec);
  c.tasks.push(t);
  const errs = C.validate(c);
  C.save(root, c);
  record(root, 'contract_task_added', { task: t.id, hash: C.contractHash(c), valid: !errs.length });
  return { task: t, valid: errs.length === 0, problems: errs };
}

/** Files Proofline itself writes during setup (agent setup included), approve and sign. They are the project's Proofline setup, never task work. */
export const SETUP_FILES = ['.gitignore', 'proofline.json', 'proofline.json.sig', 'guard/owner.pub', '.mcp.json', 'AGENTS.md'];
// Always Proofline's own. The other setup files count only while setup is what changed them (see setupPaths).
const OWN_FILES = ['proofline.json', 'proofline.json.sig', 'guard/owner.pub'];
const GITIGNORE_LINES = new Set(['.proofline/', '.proofline', 'node_modules/', 'node_modules']);
const SCOPES_DIR = 'docs/scopes/';
const mentionsProofline = (text) => { try { const p = JSON.parse(text); return !!(p.devDependencies?.['@optitransfer/proofline'] || p.dependencies?.['@optitransfer/proofline']); } catch { return false; } };

/**
 * What the "Add Proofline" commit may hold: the setup files, the scope files a plan was made from (docs/scopes/),
 * and package.json with its lockfile while the Proofline install itself is not yet committed.
 */
function setupPaths(root) {
  const tracked = (f) => git(['ls-files', '--error-unmatch', '--', f], root).ok;
  const files = OWN_FILES.filter((f) => fs.existsSync(path.join(root, f)));
  // AGENTS.md and .mcp.json only while new (agent setup wrote them); a tracked one being edited is the user's work.
  for (const f of ['.mcp.json', 'AGENTS.md']) if (fs.existsSync(path.join(root, f)) && !tracked(f)) files.push(f);
  // .gitignore when new, or when the only change is the lines setup adds.
  if (fs.existsSync(path.join(root, '.gitignore'))) {
    if (!tracked('.gitignore')) files.push('.gitignore');
    else {
      const d = git(['diff', '-U0', 'HEAD', '--', '.gitignore'], root).out.split('\n').filter((l) => /^[+-](?![+-])/.test(l));
      if (d.length && d.every((l) => l[0] === '+' && GITIGNORE_LINES.has(l.slice(1).trim()))) files.push('.gitignore');
    }
  }
  const scopes = [
    ...git(['ls-files', '--others', '--exclude-standard', '--', SCOPES_DIR], root).out.split('\n'),
    ...git(['diff', '--name-only', 'HEAD', '--', SCOPES_DIR], root).out.split('\n'),
  ].map((f) => f.trim()).filter(Boolean);
  const out = [...files, ...new Set(scopes)];
  let now = null; try { now = fs.readFileSync(path.join(root, 'package.json'), 'utf8'); } catch { now = null; }
  const atHead = git(['show', 'HEAD:package.json'], root);
  if (now && mentionsProofline(now) && !(atHead.ok && mentionsProofline(atHead.out))) {
    out.push('package.json');
    if (fs.existsSync(path.join(root, 'package-lock.json'))) out.push('package-lock.json');
  }
  return out;
}
const isSetupPath = (f) => SETUP_FILES.includes(f) || f.startsWith(SCOPES_DIR) || f === 'package.json' || f === 'package-lock.json';

/**
 * Before a task's base is pinned: commit Proofline's own setup files when they are new or changed, through the
 * installed hooks, so the task's diff holds only the task's work. Nothing else is staged or committed.
 */
function commitSetupFiles(root) {
  const files = setupPaths(root);
  if (!files.length) return null;
  const st = git(['status', '--porcelain', '--', ...files], root);
  if (!st.ok || !st.out.trim()) return null;
  const add = git(['add', '--', ...files], root);
  if (!add.ok) throw new Error(`could not stage the Proofline setup files: ${add.err}`);
  let ci = git(['commit', '-q', '-m', 'Add Proofline', '--', ...files], root);
  // Git has no user identity here (common on a fresh Linux machine or container). The setup commit is Proofline's
  // own, so it is made as "Proofline" rather than blocking the user; their own commits still need their identity.
  const noIdentity = !ci.ok && /Author identity unknown|Please tell me who you are|unable to auto-detect|empty ident/i.test(`${ci.err}\n${ci.out}`);
  if (noIdentity) ci = git(['-c', 'user.name=Proofline', '-c', 'user.email=proofline@localhost', 'commit', '-q', '-m', 'Add Proofline', '--', ...files], root);
  if (!ci.ok) throw new Error(`could not commit the Proofline setup files (${files.join(', ')}): ${ci.err || ci.out}`);
  const sha = git(['rev-parse', 'HEAD'], root).out;
  record(root, 'setup_committed', { commit: sha, files, ...(noIdentity ? { identity: 'Proofline' } : {}) });
  return { commit: sha, files, noIdentity };
}

/**
 * The base a new task starts from. The default base when HEAD adds only Proofline's setup files on top of it
 * (so a feature branch whose only extra commit is "Add Proofline" starts past that commit); else that default;
 * else, with no remote, HEAD. Always a resolved commit, never the word HEAD.
 */
function setupBase(root, resolvedDefault) {
  const head = git(['rev-parse', '--verify', '--quiet', 'HEAD^{commit}'], root);
  if (!head.ok || !head.out) return resolvedDefault || null;
  if (!resolvedDefault) return head.out;
  if (resolvedDefault === head.out) return resolvedDefault;
  if (!git(['merge-base', '--is-ancestor', resolvedDefault, head.out], root).ok) return resolvedDefault;
  const changed = git(['diff', '--name-only', resolvedDefault, head.out, '--'], root).out.split('\n').filter(Boolean);
  // Start past the default base only when everything on top of it is Proofline's own setup commit(s).
  const subjects = git(['log', '--format=%s', `${resolvedDefault}..${head.out}`], root).out.split('\n').filter(Boolean);
  return changed.length && changed.every(isSetupPath) && subjects.length && subjects.every((s) => s === 'Add Proofline') ? head.out : resolvedDefault;
}

export function taskNext(root, { owner, base: explicitBase, task: requested } = {}) {
  const settled = settleLanded(root);
  let c;
  try { c = C.load(root); } catch { c = { tasks: [] }; }
  C.checkOwner(c, owner);
  let n;
  if (requested) {
    const t = c.tasks.find((candidate) => candidate.id === requested);
    if (!t) throw new Error(`unknown task ${requested}`);
    if (!C.inLane(t, owner)) throw new Error(`task ${requested} is owned by ${t.owner || 'another lane'}`);
    const status = E.taskStatus(root, c);
    const skip = c.tasks.map((candidate) => candidate.id).filter((id) => landedWhy(root, id));
    const waiting = (t.depends_on || []).filter((id) => status[id]?.status !== 'verified' && !skip.includes(id));
    if (waiting.length) throw new Error(`task ${requested} waits on ${waiting.join(', ')}`);
    n = { done: false, task: t.id, phase: t.phase, status: status[t.id]?.status || 'not_started', brief: E.brief(c, t, status) };
  } else {
    n = E.next(root, { owner, skip: c.tasks.map((t) => t.id).filter((id) => landedWhy(root, id)) });
  }
  if (n.task && (n.status === 'not_started' || explicitBase)) {
    const loaded = C.load(root);
    let base;
    if (explicitBase) {
      base = resolveBase(root, explicitBase);
      if (!base) throw new Error(`base revision "${explicitBase}" not found`);
    } else {
      const setupCommit = commitSetupFiles(root);
      if (setupCommit) n.setup = setupCommit;
      base = setupBase(root, resolveBase(root, C.defaultBase(loaded)));
      if (!base) throw new Error('the repository has no commit yet: commit your project once, then run proofline next');
    }
    record(root, 'task_started', { task: n.task, base, ...(owner ? { owner } : {}) }); n.status = 'in_progress';
  }
  if (n.task) {
    fs.writeFileSync(path.join(root, '.proofline', 'active'), n.task + '\n');
    n.base = E.latestStart(root, n.task);
    if (n.setup) n.brief += `\n\n## Setup committed\nProofline's setup files (${n.setup.files.join(', ')}) were committed as "Add Proofline" (${n.setup.commit.slice(0, 8)}) so this task's diff holds only its own work. Push or merge that commit with the task.${n.setup.noIdentity ? ' Git has no user identity configured here, so it was committed as "Proofline"; set yours before your own commits: git config user.name "<name>" && git config user.email "<email>".' : ''}`;
    if (n.base) n.brief += `\n\n## Base\nPinned at start: ${n.base}. The pin lives in the local .proofline/ log; in another clone, gate with \`--base ${n.base}\`, or end the task commit message with the trailer \`Proofline-Base: ${n.base}\`.`;
  }
  if (settled) {
    n.landed = settled.message;
    if (n.brief) n.brief = `${settled.message}\n\n${n.brief}`;
    else n.message = n.message ? `${settled.message}\n\n${n.message}` : settled.message;
  }
  return n;
}

export const activeTask = (root) => { try { return fs.readFileSync(path.join(root, '.proofline', 'active'), 'utf8').trim() || null; } catch { return null; } };

const activePath = (root) => path.join(root, '.proofline', 'active');

/** Task id named by a commit message: a (TASK-ID) subject suffix, else a Proofline-Task trailer. */
export function taskFromMessage(body, known) {
  const subject = String(body || '').split('\n')[0];
  const m = subject.match(/\(([A-Za-z][A-Za-z0-9-]*)\)\s*$/);
  if (m && known.has(m[1])) return m[1];
  const last = String(body || '').trim().split(/\n[ \t]*\n/).pop() || '';
  for (const line of last.split('\n')) {
    const t = line.match(/^Proofline-Task:[ \t]*(\S+)\s*$/);
    if (t && known.has(t[1])) return t[1];
  }
  return null;
}

/** Newest commit on origin/main that names `id`, or null. */
function namedHeadOnMain(root, id) {
  const log = git(['log', 'origin/main', '-z', '--format=%H%x1f%B'], root);
  if (!log.ok || !log.out) return null;
  const known = new Set([id]);
  for (const rec of log.out.split('\0')) {
    const i = rec.indexOf('\x1f');
    if (i < 0) continue;
    const sha = rec.slice(0, i).trim();
    if (taskFromMessage(rec.slice(i + 1), known)) return sha;
  }
  return null;
}

/**
 * A pushed criterion PASS in the latest report.
 * A PASS recorded at an older HEAD is stale once the task has new commits, so it does not count as landed.
 * A report with no head (a recorded PASS and nothing else) still counts.
 */
function pushedPass(root, id) {
  let head = null;
  let pass = false;
  try {
    const j = JSON.parse(fs.readFileSync(path.join(root, '.proofline', 'reports', `${id}-latest.json`), 'utf8'));
    pass = (j.results || []).some((r) => r.type === 'pushed' && r.status === 'pass');
    if (typeof j.head === 'string' && /^[0-9a-f]{40}$/.test(j.head)) head = j.head;
  } catch { return false; }
  if (!pass) return false;
  if (!head) {
    const log = readLog(root);
    for (let i = log.length - 1; i >= 0; i--) {
      const e = log[i];
      if (e.type === 'gate' && e.data?.task === id && /^[0-9a-f]{40}$/.test(e.data.head || '')) { head = e.data.head; break; }
    }
  }
  if (!head) return true;
  return git(['rev-parse', 'HEAD'], root).out === head;
}

/** Why an active task has landed, or null. Does not touch the active file. */
export function landedWhy(root, id) {
  let c;
  try { c = C.load(root); } catch { return null; }
  if (!c.tasks?.some((t) => t.id === id)) return null;
  const sha = namedHeadOnMain(root, id);
  if (sha) return { kind: 'head', sha };
  if (pushedPass(root, id)) return { kind: 'pushed' };
  return null;
}

function landedMessage(id, why) {
  if (why.kind === 'head') return `${id} landed: its head ${why.sha.slice(0, 8)} is an ancestor of origin/main. Cleared .proofline/active.`;
  return `${id} landed: its pushed criterion has a PASS record. Cleared .proofline/active.`;
}

/** Clear .proofline/active when that task has landed. Returns the sentence to report, or null. */
export function settleLanded(root) {
  const id = activeTask(root);
  if (!id) return null;
  const why = landedWhy(root, id);
  if (!why) return null;
  fs.rmSync(activePath(root), { force: true });
  return { task: id, message: landedMessage(id, why) };
}

/** Server default-branch head for this push URL, from `git ls-remote` now. Never reads refs/remotes. */
function serverDefaultHead(root, pushUrl) {
  if (typeof pushUrl !== 'string' || !pushUrl.trim()) return { ok: false };
  const ls = git(['ls-remote', pushUrl, 'HEAD'], root);
  if (!ls.ok) return { ok: false };
  const sha = (ls.out.split(/\s+/)[0] || '');
  if (!sha) return { ok: true, sha: '' };
  if (!/^[0-9a-f]{40}$/i.test(sha)) return { ok: false };
  return { ok: true, sha };
}

function commitsOnPushLine(root, line, pushUrl) {
  const p = line.trim().split(/\s+/);
  if (p.length < 4) return [];
  const local = p[1];
  const remote = p[3];
  if (!/^[0-9a-f]{40}$/i.test(local) || /^0+$/.test(local)) return [];
  // Existing branch: remote..local. New branch: every commit reachable from local.
  // Already sent means reachable from the server default-branch head. A local
  // remote-tracking ref is not that head. An unreadable server gates the whole range.
  const range = /^0+$/.test(remote) ? [local] : [`${remote}..${local}`];
  const listed = git(['rev-list', ...range], root);
  if (!listed.ok) return [];
  const all = listed.out ? listed.out.split('\n').filter(Boolean) : [];
  const uncertainHistory = (commits) => Object.assign(commits, { uncertainHistory: true });
  const server = serverDefaultHead(root, pushUrl);
  if (!server.ok) return uncertainHistory(all);
  if (!server.sha) return all;
  if (!git(['cat-file', '-e', `${server.sha}^{commit}`], root).ok) return uncertainHistory(all);
  const filtered = git(['rev-list', ...range, '--not', server.sha], root);
  if (!filtered.ok) return uncertainHistory(all);
  return filtered.out ? filtered.out.split('\n').filter(Boolean) : [];
}

export function evidenceRecord(root, type, data, actor = 'agent') {
  // Agent-recorded evidence is stored as a claim-class event; it is never used to pass a gate.
  return record(root, `agent_${type}`, data, { actor });
}

/** Task and phase status; with `owner`, that owner's tasks and unowned ones (phases counted over them). */
export function status(root, { owner } = {}) {
  const all = C.load(root);
  C.checkOwner(all, owner);
  const c = owner ? { ...all, tasks: all.tasks.filter((t) => C.inLane(t, owner)) } : all;
  return { project: c.project, ...(owner ? { owner } : {}), tasks: E.taskStatus(root, c), phases: E.phaseStatus(root, c), chain: verifyChain(root), active: activeTask(root) };
}

/** Brief for one task, with the base verify and gate will use (`base`: as --base); with `owner`, another owner's task is refused. */
export function taskBrief(root, id, { owner, base } = {}) {
  const c = C.load(root);
  C.checkOwner(c, owner);
  const t = c.tasks.find((x) => x.id === id);
  if (!t) throw new Error(`unknown task ${id}`);
  if (!C.inLane(t, owner)) throw new Error(`task ${id} is owned by ${t.owner}, not ${owner}`);
  return E.brief(c, t) + '\n\n' + E.baseBrief(root, c, t, base);
}

export function report(root, taskId) {
  const f = path.join(root, '.proofline', 'reports', `${taskId}-latest.md`);
  if (!fs.existsSync(f)) return { error: `no gate report for ${taskId}; run gate first` };
  return { markdown: fs.readFileSync(f, 'utf8'), json: readJson(path.join(root, '.proofline', 'reports', `${taskId}-latest.json`)) };
}

/** Bytes of the staged proofline.json, or null when it is not in the index. */
function stagedContract(root) {
  const r = spawnSync('git', ['cat-file', 'blob', ':proofline.json'], { cwd: root, maxBuffer: 64 << 20 });
  return r.status === 0 ? r.stdout : null;
}

/** Directory from `init --approvals`, stored in .proofline/config.json. Null when unset. */
export function approvalsDir(root) {
  try {
    const c = JSON.parse(fs.readFileSync(path.join(root, '.proofline', 'config.json'), 'utf8'));
    return typeof c.approvals === 'string' && c.approvals.trim() ? c.approvals : null;
  } catch { return null; }
}

/** pre-commit: forbidden actions + contract weakening of the staged contract vs HEAD. Fast.
 *  A weakening passes only when an approval marker named with the sha256 of those bytes exists.
 *  What else is staged does not matter. There is no bypass. */
export function hookPreCommit(root) {
  // Do not clear here. The commit under way is not HEAD yet, so a PASS recorded at the
  // current head would look landed and the active task would be dropped before its own commit.
  const c = C.load(root);
  const head = git(['rev-parse', '--verify', '--quiet', 'HEAD'], root);
  if (!head.ok) return { ok: true, msg: 'first commit' };
  const f = scanForbidden(root, 'HEAD', { ...C.DEFAULT_FORBIDDEN, ...(c.forbidden || {}) });
  const staged = stagedContract(root);
  let w = [];
  let note = '';
  if (staged) {
    let cur; try { cur = JSON.parse(staged.toString('utf8')); } catch { return { ok: false, msg: 'staged proofline.json is not valid JSON' }; }
    let base = null; const s = git(['show', 'HEAD:proofline.json'], root); if (s.ok) try { base = JSON.parse(s.out); } catch {}
    w = C.weakenings(base, cur);
    const fields = base && cur ? C.contractFieldChanges(base, cur) : [];
    if (w.length || fields.length) {
      // Same check as verify and gate: a regular file named with the sha256 of these bytes.
      const mark = approvalMarker(root, staged);
      if (mark.approved) w = [];
      else {
        note = [`sha256 ${mark.hex}`, mark.marker ? `marker ${mark.marker}` : 'marker (no approvals directory configured)'].join('\n');
        // One explanation line. A non-weakening edit is still the hash refusal.
        w = [w.length ? w.join('; ') : 'canonical bytes differ from HEAD'];
      }
    }
  } else if (git(['cat-file', '-e', 'HEAD:proofline.json'], root).ok) {
    // Removed from the index. There are no staged bytes, so no marker name can approve the removal.
    let base = null; const s = git(['show', 'HEAD:proofline.json'], root); if (s.ok) try { base = JSON.parse(s.out); } catch {}
    w = C.weakenings(base, { tasks: [] });
    note = 'staged proofline.json is absent, so no approval marker can be bound to its bytes';
  }
  const problems = [...f.map((x) => `forbidden ${x.rule}: ${x.file}: ${x.line} (${x.why})`), ...w.map((x) => `contract weakened: ${x}`), ...(note ? [note] : [])];
  return { ok: problems.length === 0, msg: problems.join('\n') };
}

const GIT_ENV = ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_PREFIX', 'GIT_COMMON_DIR', 'GIT_OBJECT_DIRECTORY', 'GIT_NAMESPACE', 'GIT_QUARANTINE_PATH'];

/** A pre-push hook exports GIT_DIR. Drop it so the gate sees the temporary worktree, then put it back. */
function withoutGitEnv(fn) {
  const saved = {};
  for (const k of GIT_ENV) {
    if (Object.prototype.hasOwnProperty.call(process.env, k)) { saved[k] = process.env[k]; delete process.env[k]; }
  }
  try { return fn(); }
  finally {
    for (const k of GIT_ENV) {
      if (Object.prototype.hasOwnProperty.call(saved, k)) process.env[k] = saved[k];
      else delete process.env[k];
    }
  }
}

const GATE_BOOTSTRAP_TIMEOUT_S = 300;
const GATE_BOOTSTRAP_CMD = 'npm ci --ignore-scripts --no-audit --no-fund';

/** Install locked dependencies in the disposable gate worktree, never in the pushing checkout. */
function bootstrapGateDependencies(root) {
  if (!fs.existsSync(path.join(root, 'package.json'))) return null;
  if (!['package-lock.json', 'npm-shrinkwrap.json'].some((f) => fs.existsSync(path.join(root, f)))) return null;
  let pkg;
  try { pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')); }
  catch (e) { return { ok: false, msg: `dependency bootstrap could not read package.json: ${e.message}` }; }
  const needed = ['dependencies', 'devDependencies'].some((k) => pkg[k] && typeof pkg[k] === 'object' && Object.keys(pkg[k]).length > 0);
  if (!needed) return null;
  const r = run(GATE_BOOTSTRAP_CMD, { cwd: root, timeoutS: GATE_BOOTSTRAP_TIMEOUT_S });
  if (r.exit === 0 && !r.timedOut) return { ok: true };
  const output = tail((r.stderr || '') + (r.stdout ? `\n${r.stdout}` : ''), 1200).trim();
  return { ok: false, msg: `dependency bootstrap failed: ${GATE_BOOTSTRAP_CMD} ${r.timedOut ? `timed out after ${GATE_BOOTSTRAP_TIMEOUT_S}s` : `exited ${r.exit}`}${output ? `\n${output}` : ''}` };
}

/**
 * Gate `id` at `sha` in a temporary worktree. The base is the most recent start pin in `root`,
 * otherwise the parent of `sha`. The refusal names that base. Stale evidence in `root` is not copied.
 */
function gateAtCommit(root, sha, id) {
  const pinned = E.latestStart(root, id);
  const parent = git(['rev-parse', '--verify', '--quiet', `${sha}^`], root);
  const baseRef = pinned || (parent.ok ? parent.out : null);
  const named = baseRef || 'none';
  if (!baseRef) return { ok: false, msg: `${id} at ${sha}: no base\nbase ${named}` };
  return withoutGitEnv(() => {
    const wt = fs.mkdtempSync(path.join(os.tmpdir(), 'proofline-push-'));
    let added = false;
    try {
      const add = git(['worktree', 'add', '--detach', '--force', wt, sha], root);
      if (!add.ok) return { ok: false, msg: `${id} at ${sha}: worktree failed: ${add.err}\nbase ${baseRef}` };
      added = true;
      // The contract deliberately stays untracked (scope and hygiene keep it out of the
      // tree), so a commit does not carry it. A gate at that commit still needs it: copy
      // the root's contract into the fresh worktree when the commit does not track one.
      for (const f of ['proofline.json']) {
        if (!fs.existsSync(path.join(wt, f)) && fs.existsSync(path.join(root, f))) fs.copyFileSync(path.join(root, f), path.join(wt, f));
      }
      const bootstrap = bootstrapGateDependencies(wt);
      if (bootstrap && !bootstrap.ok) return { ok: false, msg: `${id} at ${sha}: ${bootstrap.msg}\nbase ${baseRef}` };
      let g;
      try { g = E.gate(wt, id, { skipTypes: ['pushed'], base: baseRef }); }
      catch (e) { return { ok: false, msg: `${id} at ${sha}: ${e.message}\nbase ${baseRef}` }; }
      const used = g.base || baseRef;
      if (g.head !== sha) return { ok: false, msg: `${id} at ${sha}: final evidence head ${g.head || 'unknown'} does not match requested SHA ${sha}\nbase ${used}` };
      if (g.decision !== 'PASS') return { ok: false, msg: `${id} at ${sha}: ${g.decision}\nbase ${used}\n${g.corrective_prompt}` };
      return { ok: true, msg: `gated ${id} at ${sha}\nbase ${used}` };
    } finally {
      if (added) git(['worktree', 'remove', '--force', wt], root);
      fs.rmSync(wt, { recursive: true, force: true });
    }
  });
}

/**
 * pre-push. A push is gated on the commit being pushed: the local sha from stdin, at that sha,
 * not the checked-out HEAD. The task is the (TASK-ID) subject suffix or a Proofline-Task trailer.
 * A commit that names none falls back to the active task. No active task and no named task is a refusal
 * that prints `proofline next`. An active task that has landed is cleared and never gated.
 * With no push lines (a direct call), the previous rule stands: the active task, else every in-progress or failed task.
 */
export function hookPrePush(root, { lines, pushUrl } = {}) {
  // stdin lines are `<local ref> <local sha> <remote ref> <remote sha>`. The gated revision is that sha.
  if (lines == null) {
    let raw = '';
    try { if (!process.stdin.isTTY) raw = fs.readFileSync(0, 'utf8'); } catch { raw = ''; }
    lines = raw.split('\n').filter((l) => l.trim());
  }
  const settled = settleLanded(root);
  const c = C.load(root);
  const errs = C.validate(c);
  const note = settled?.message || '';
  const join = (...parts) => parts.flat().filter(Boolean).join('\n\n');
  if (errs.length) return { ok: false, msg: join(note, 'contract invalid:\n' + errs.join('\n')) };
  const haveLines = Array.isArray(lines) && lines.some((l) => l.trim());
  if (haveLines) {
    const known = new Set(c.tasks.map((t) => t.id));
    const lists = lines.map((l) => commitsOnPushLine(root, l, pushUrl));
    const commits = [...new Set(lists.flat())];
    const uncertainHistory = new Set(lists.filter((l) => l.uncertainHistory).flat());
    if (commits.length) {
      const active = activeTask(root);
      const activeLive = active && !landedWhy(root, active) ? active : null;
      const jobs = [];
      const unlabeled = [];
      const inBase = [];
      const activePin = activeLive ? E.latestStart(root, activeLive) : null;
      for (const sha of commits) {
        const body = git(['log', '-1', '--format=%B', sha], root).out || '';
        const id = taskFromMessage(body, known);
        if (id) jobs.push({ sha, id });
        else if (activeLive && activePin && git(['merge-base', '--is-ancestor', sha, activePin], root).ok) inBase.push(sha);
        else if (activeLive) jobs.push({ sha, id: activeLive });
        else unlabeled.push(sha);
      }
      if (!jobs.length && !unlabeled.length && inBase.length) return { ok: true, msg: join(note, `${inBase.length} commit${inBase.length === 1 ? '' : 's'} at or under the base of ${activeLive}; not task work.`) };
      const unlabeledInPush = unlabeled.filter((sha) => !uncertainHistory.has(sha));
      if (jobs.length && unlabeledInPush.length) return { ok: false, msg: join(note, `${unlabeledInPush.length} unlabeled commit${unlabeledInPush.length === 1 ? '' : 's'} cannot be gated: no active task, while other commits name a task.\nNext step: proofline next`) };
      if (!jobs.length) {
        const started = readLog(root).some((e) => e.type === 'task_started');
        if (!started) return { ok: true, msg: join(note, 'No task has a start record. Next step: proofline next') };
        return { ok: false, msg: join(note, 'no active task and no commit names a task.\nNext step: proofline next') };
      }
      const bad = [];
      const good = [];
      for (const job of jobs) {
        if (!c.tasks.some((t) => t.id === job.id)) continue;
        const g = gateAtCommit(root, job.sha, job.id);
        if (!g.ok) bad.push(g.msg);
        else if (g.msg) good.push(g.msg);
      }
      return { ok: bad.length === 0, msg: join(note, bad.length ? bad.join('\n\n') : good.join('\n\n')) };
    }
  }
  const st = E.taskStatus(root, c);
  const active = activeTask(root);
  let ids = active ? [active] : Object.keys(st).filter((k) => st[k].status === 'in_progress' || st[k].status === 'failed');
  ids = ids.filter((id) => !landedWhy(root, id));
  const out = [];
  for (const id of ids) {
    if (!c.tasks.some((t) => t.id === id)) continue;
    const g = E.gate(root, id, { skipTypes: ['pushed'] });
    if (g.decision !== 'PASS') out.push(`${id}: ${g.decision}\n${g.corrective_prompt}`);
  }
  return { ok: out.length === 0, msg: join(note, out.join('\n\n')) };
}
