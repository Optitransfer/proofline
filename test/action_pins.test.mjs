import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');
const PIN = /^@[0-9a-f]{40}$/;

function usesEntries(source) {
  return source.split(/\r?\n/).flatMap((line) => {
    const match = line.match(/^\s*(?:-\s*)?uses:\s*(.*?)\s*$/);
    if (!match) return [];
    let value = match[1].replace(/\s+#.*$/, '').trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    return [value];
  });
}

function pinErrors(source) {
  return usesEntries(source).filter((uses) => !uses.startsWith('./') && !PIN.test(uses.slice(uses.lastIndexOf('@'))));
}

test('every non-local uses entry in the root action and repository workflows is commit-pinned', () => {
  const directory = path.join(ROOT, '.github', 'workflows');
  const files = [path.join(ROOT, 'action.yml'), ...fs.readdirSync(directory).filter((file) => /\.ya?ml$/.test(file)).map((file) => path.join(directory, file))];
  const entries = files.flatMap((file) => usesEntries(fs.readFileSync(file, 'utf8')));
  assert.ok(entries.some((uses) => !uses.startsWith('./')));
  for (const file of files) assert.deepEqual(pinErrors(fs.readFileSync(file, 'utf8')), [], file);
});

test('pin parser accepts local actions and exactly 40 lowercase hexadecimal commit pins', () => {
  const sha = '0123456789abcdef0123456789abcdef01234567';
  const source = [
    '- uses: ./local-action',
    `- uses: actions/checkout@${sha}`,
    `  uses: "actions/setup-node@${sha}" # immutable release`,
    '',
  ].join('\n');
  assert.deepEqual(usesEntries(source), ['./local-action', `actions/checkout@${sha}`, `actions/setup-node@${sha}`]);
  assert.deepEqual(pinErrors(source), []);
});

test('pin parser rejects tags, branches, malformed revisions, uppercase hex, and suffixes', () => {
  const sha = '0123456789abcdef0123456789abcdef01234567';
  const invalid = [
    'actions/checkout@v4',
    'actions/checkout@main',
    'actions/checkout',
    `actions/checkout@${sha.slice(1)}`,
    `actions/checkout@${sha}0`,
    `actions/checkout@${sha.toUpperCase()}`,
    `actions/checkout@${sha}/`,
    'docker://alpine:latest',
  ];
  for (const uses of invalid) assert.deepEqual(pinErrors(`- uses: ${uses}\n`), [uses], uses);
});

test('repository workflows never use pull_request_target and the event parser rejects it', () => {
  const directory = path.join(ROOT, '.github', 'workflows');
  const workflows = fs.readdirSync(directory).filter((file) => /\.ya?ml$/.test(file));
  assert.ok(workflows.length > 0);
  for (const file of workflows) {
    assert.doesNotMatch(fs.readFileSync(path.join(directory, file), 'utf8'), /^\s*pull_request_target\s*:/m, file);
  }
  assert.match('on:\n  pull_request_target:\n', /^\s*pull_request_target\s*:/m);
  assert.doesNotMatch('on:\n  pull_request:\n', /^\s*pull_request_target\s*:/m);
});
