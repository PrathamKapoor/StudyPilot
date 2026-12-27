import test from 'node:test';
import assert from 'node:assert/strict';
import {allocate, propose} from '../src/semester.js';

const date = '2030-01-01';
const tomorrow = '2030-01-02';
const now = new Date(2030, 0, 1, 9);
const window = (end, day = date) => ({date: day, start: 540, end});
const task = (id, minutes, deadline, review = false, label = id) => ({id, label, minutes, deadline, review});
const plan = (tasks, options = {}) => ({windows: [window(570)], busy: [], cap: 30, tasks, ...options});
const attempt = (deadline, overrides = {}) => ({id: 'new', topic: 'Lighting', deadline, ...overrides});
const minutes = (result, id) => result.blocks.filter(block => block.id === id)
  .reduce((total, block) => total + block.end - block.start, 0);

test('an earlier proposed review yields to feasible hard deadlines', () => {
  const original = plan([task('essay', 30, date)], {windows: [window(570), window(570, tomorrow)]});
  const before = structuredClone(original);
  const next = propose(original, attempt(date + 'T09:10'), now);
  assert.equal(minutes(next.result, 'essay'), 30);
  assert.equal(minutes(next.result, 'new'), 0);
  assert.deepEqual(next.result.missing, []);
  assert.ok(next.reason);
  assert.deepEqual(original, before);
});

test('an existing early review yields only the minutes needed by a hard deadline', () => {
  const original = plan([task('old', 12, date + 'T09:15', true), task('essay', 24, date)]);
  assert.equal(minutes(allocate(original, now), 'essay'), 18);
  const next = propose(original, attempt(date), now);
  assert.equal(minutes(next.result, 'essay'), 24);
  assert.equal(minutes(next.result, 'old'), 6);
  assert.equal(minutes(next.result, 'new'), 0);
  assert.deepEqual(next.result.missing.map(({id, minutes}) => [id, minutes]), [['old', 6]]);
});

test('a proposed review uses the available deadline slack without taking existing minutes', () => {
  const pinned = [{...window(542), id: 'essay', label: 'essay'}];
  const original = plan([task('essay', 8, date + 'T09:10'), task('reading', 10)], {
    windows: [window(570), window(570, tomorrow)], pinned,
    busy: [{date, start: 542, end: 543}], reviewPolicy: {minutes: 8},
  });
  const next = propose(original, attempt(date + 'T09:10'), now);
  assert.equal(minutes(next.result, 'new'), 1);
  assert.equal(minutes(next.result, 'essay'), 8);
  assert.equal(minutes(next.result, 'reading'), 10);
  assert.ok(next.result.blocks.some(block => block.id === 'essay' && block.start === 540 && block.end === 542));
  assert.deepEqual(next.result.missing, []);
});

test('a feasible untimed commitment keeps its minutes when little capacity is free', () => {
  const next = propose(plan([task('reading', 28)]), attempt(date), now);
  assert.equal(minutes(next.result, 'reading'), 28);
  assert.equal(minutes(next.result, 'new'), 2);
  assert.equal(next.result.blocks[0].id, 'reading');
});

test('a dated review uses an open slot without shifting existing work', () => {
  const next = propose(plan([task('reading', 10)], {windows: [window(570), window(570, tomorrow)]}),
    attempt(date), now);
  assert.deepEqual(next.result.blocks.map(({id, start, end}) => [id, start, end]), [
    ['reading', 540, 550], ['new', 550, 565],
  ]);
});

test('an equivalent same-topic review covers a new attempt without another task', () => {
  const original = plan([task('old', 15, date, true, 'Review  LIGHTING ')]);
  const next = propose(original, attempt(date, {topic: ' lighting '}), now);
  assert.deepEqual(next.tasks, original.tasks);
  assert.equal(minutes(next.result, 'old'), 15);
  assert.ok(next.reason);
});

test('a later same-topic review moves earlier when that covers the attempt without losing work', () => {
  const original = plan([task('essay', 15, date + 'T09:30'), task('old', 15, tomorrow, true, 'Review Lighting')]);
  const next = propose(original, attempt(date + 'T09:15'), now);
  assert.equal(next.tasks.length, 2);
  assert.deepEqual(next.result.blocks.map(({id, start, end}) => [id, start, end]), [
    ['old', 540, 555], ['essay', 555, 570],
  ]);
});

test('same-topic minutes after the new deadline do not count as coverage', () => {
  const original = plan([task('old', 15, tomorrow, true, 'Review Lighting')], {
    windows: [window(550), window(570, tomorrow)],
    pinned: [{...window(555, tomorrow), id: 'old', label: 'Review Lighting'}],
  });
  const next = propose(original, attempt(date), now);
  assert.equal(minutes(next.result, 'old'), 15);
  assert.equal(minutes(next.result, 'new'), 10);
  assert.ok(next.result.blocks.some(block => block.id === 'new' && block.date === date));
  assert.deepEqual(next.result.missing, []);
});

test('a new review is skipped when it would only replace already covered topic minutes', () => {
  const original = plan([task('old', 20, tomorrow, true, 'Review Lighting')]);
  const next = propose(original, attempt(date + 'T09:10'), now);
  assert.deepEqual(next.tasks, original.tasks);
  assert.equal(minutes(next.result, 'old'), 20);
  assert.equal(minutes(next.result, 'new'), 0);
});

import {courseWork} from '../src/course-work.js';
test('a past deadline is disclosed without preventing unrelated course work',()=>{
 const old={id:'past',title:'Sculpture',deadline:'2029-12-30',modules:[{lessons:[{title:'Clay',minutes:15}]}]};
 const work=courseWork({id:'current',title:'Studio'},[old],{},now);
 assert.equal(work.tasks[0].deadline,undefined);
 assert.match(work.notes.join(' '),/Past target omitted/);
 assert.equal(allocate(plan(work.tasks),now).blocks[0].label,'Sculpture · Clay');
});
