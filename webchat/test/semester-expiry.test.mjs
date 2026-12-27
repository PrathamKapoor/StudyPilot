import test from 'node:test';
import assert from 'node:assert/strict';
import {allocate, propose} from '../src/semester.js';

const date = '2030-01-02';
const now = new Date(2030, 0, 2, 9, 1);
const active = {id: 'active', label: 'Active assignment', minutes: 3, deadline: `${date}T09:09`};
const attempt = {id: 'review', topic: 'Algebra', deadline: `${date}T09:11`};
const plan = {
  windows: [
    {date: '2030-01-01', start: 540, end: 560},
    {date, start: 535, end: 541},
    {date, start: 540, end: 547},
    {date, start: 543, end: 552},
  ],
  busy: [
    {day: now.getDay(), start: 542, end: 544},
    {date, start: 543, end: 546},
  ],
  cap: 6,
  reviewPolicy: {minutes: 4},
  tasks: [active],
};

test('a proposal reports expired work as missing and uses only unique unblocked future minutes', () => {
  const expired = {id: 'expired', label: 'Expired assignment', minutes: 4, deadline: `${date}T09:00`};
  const next = propose({...plan, tasks: [expired, active]}, attempt, now);

  assert.deepEqual(next.result.blocks, [
    {id: 'active', label: active.label, date, start: 541, end: 542},
    {id: 'active', label: active.label, date, start: 546, end: 548},
    {id: 'review', label: 'Review Algebra', date, start: 548, end: 551},
  ]);
  assert.deepEqual(next.result.missing, [{id: 'expired', label: expired.label, minutes: 4}]);
  assert.equal(next.result.remaining, 0);
  assert.equal(next.tasks.find(task => task.id === attempt.id)?.minutes, 3);
});

test('an expired review deadline leaves the active allocation available', () => {
  const next = propose(plan, {...attempt, deadline: '2030-01-01'}, now);

  assert.deepEqual(next.tasks, plan.tasks);
  assert.deepEqual(next.result, allocate(plan, now));
});
