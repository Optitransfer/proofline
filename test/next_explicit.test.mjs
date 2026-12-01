import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import * as P from '../src/index.mjs';
import { addTask, commitBeforeBase, repo } from './helpers.mjs';

test('an explicit next task honors the lane and verified dependencies, not phase order', () => {
  const root = repo();
  addTask(root, { id: 'DESIGN', title: 'Earlier design work', phase: 'design', owner: 'lane-c', depends_on: [] });
  addTask(root, { id: 'PROD', title: 'Approved production work', phase: 'implement', owner: 'lane-c', depends_on: [] });
  addTask(root, { id: 'LATER', title: 'Dependent work', phase: 'implement', owner: 'lane-c', depends_on: ['PROD'] });
  commitBeforeBase(root);

  const selected = P.taskNext(root, { task: 'PROD', owner: 'lane-c' });
  assert.equal(selected.task, 'PROD');
  assert.equal(selected.status, 'in_progress');
  assert.equal(fs.readFileSync(path.join(root, '.proofline', 'active'), 'utf8').trim(), 'PROD');
  assert.throws(() => P.taskNext(root, { task: 'LATER', owner: 'lane-c' }), /waits on PROD/);
  assert.throws(() => P.taskNext(root, { task: 'PROD', owner: 'lane-b' }), /owned by lane-c/);
  assert.throws(() => P.taskNext(root, { task: 'MISSING', owner: 'lane-c' }), /unknown task/);
});
