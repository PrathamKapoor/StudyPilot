import test from 'node:test';
import assert from 'node:assert/strict';
import {allocate, propose} from '../src/semester.js';

const date = '2030-01-01';
const nextDate = '2030-01-02';
const now = new Date(2030, 0, 1, 9);
const task = (id, minutes, deadline, review = false) => ({id, label: id, minutes, deadline, review});
const plan = (tasks, options = {}) => ({
  windows: [{date, start: 540, end: 570}], busy: [], cap: 30, tasks, ...options,
});
const placements = result => result.blocks.map(({id, date, start, end}) => [id, date, start, end]);

test('an earlier deadline wins even against a review', () => {
  const result = allocate(plan([task('review', 30, nextDate, true), task('work', 30, date)], {
    windows: [{date, start: 540, end: 570}, {date: nextDate, start: 540, end: 570}],
  }), now);
  assert.deepEqual(placements(result), [['work', date, 540, 570], ['review', nextDate, 540, 570]]);
  assert.deepEqual(result.missing, []);
});

test('timed deadlines are exclusive and date-only deadlines include the day', () => {
  const result = allocate(plan([
    task('date-only', 2, date, true), task('timed', 3, `${date}T09:04`),
  ]), new Date(2030, 0, 1, 9, 0, 0, 1));
  assert.deepEqual(placements(result), [['timed', date, 541, 544], ['date-only', date, 544, 546]]);
  assert.equal(result.remaining, 24);
  for (const deadline of [`${date}T24:00`, `${date}T09:4`, '2030-02-30T09:04', `${date}T08:59`]) {
    assert.throws(() => allocate(plan([task('work', 1, deadline)]), now));
  }
});

test('review preference breaks equal deadlines and preserves other ties', () => {
  const result = allocate(plan([task('first', 1, date), task('review', 1, date, true), task('second', 1, date)]), now);
  assert.deepEqual(result.blocks.map(block => block.id), ['review', 'first', 'second']);
});

test('a date deadline ties with midnight at the start of the next day', () => {
  const result = allocate(plan([task('work', 1, date), task('review', 1, `${nextDate}T00:00`, true)]), now);
  assert.deepEqual(result.blocks.map(block => block.id), ['review', 'work']);
});

test('fixed work reserves its time and cap and credits the matching task', () => {
  const pinned = [{id: 'work', label: 'work', date, start: 548, end: 550}];
  const schedule = plan([task('work', 3, date), task('other', 3)], {
    cap: 5, pinned,
    busy: [{date, start: 540, end: 541}, {day: now.getDay(), start: 542, end: 543}],
  });
  const before = structuredClone(schedule);
  const result = allocate(schedule, now);
  assert.deepEqual(placements(result), [
    ['work', date, 541, 542], ['other', date, 543, 545], ['work', date, 548, 550],
  ]);
  assert.deepEqual(result.missing, [{id: 'other', label: 'other', minutes: 1}]);
  assert.equal(result.remaining, 0);
  assert.deepEqual(schedule, before);
  assert.throws(() => allocate({...schedule, cap: 1}, now));
  assert.throws(() => allocate({...schedule, busy: [...schedule.busy, pinned[0]]}, now));
});

test('review proposals use a bounded policy and default to 15 minutes', () => {
  const attempt = {id: 'r', topic: 'Synthetic', deadline: `${date}T09:10`};
  const original = plan([]);
  assert.equal(propose(original, {...attempt, deadline: undefined}, now).tasks[0].minutes, 15);
  const next = propose({...original, reviewPolicy: {minutes: 8}}, attempt, now);
  assert.equal(next.tasks[0].minutes, 8);
  assert.deepEqual(placements(next.result), [['r', date, 540, 548]]);
  for (const minutes of [0, -1, 1.5, 61, Infinity, '8']) {
    assert.throws(() => propose({...original, reviewPolicy: {minutes}}, attempt, now));
  }
});

function bestAllocation(candidates, tasks, priority, cap, fixed) {
  const counts = tasks.map(() => 0);
  const used = [0, 0];
  if (fixed) {
    used[fixed.day]++;
    if (fixed.owner >= 0) counts[fixed.owner]++;
  }
  let best = [...counts];
  function visit(index) {
    if (index === candidates.length) {
      const difference = priority.map(i => counts[i] - best[i]).find(change => change !== 0);
      if (difference > 0) best = [...counts];
      return;
    }
    const slot = candidates[index];
    visit(index + 1);
    if (used[slot.day] === cap) return;
    tasks.forEach(({minutes, cutoff}, i) => {
      if (counts[i] === minutes || slot.time >= cutoff) return;
      counts[i]++;
      used[slot.day]++;
      visit(index + 1);
      used[slot.day]--;
      counts[i]--;
    });
  }
  visit(0);
  return best;
}

test('seeded tiny schedules agree with an exhaustive feasibility oracle', () => {
  let seed = 24817;
  const random = max => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor(seed / 2 ** 32 * max);
  };
  const dates = [date, nextDate];
  const deadlines = [
    [`${date}T09:01`, 541], [`${date}T09:03`, 543], [date, 1440],
    [`${nextDate}T00:00`, 1440], [`${nextDate}T09:02`, 1982], [nextDate, 2880], [undefined, Infinity],
  ];
  for (let trial = 0; trial < 250; trial++) {
    const partial = random(2), cap = 1 + random(4);
    const tinyNow = new Date(2030, 0, 1, 9, 0, partial);
    const tinyTasks = Array.from({length: 1 + random(3)}, (_, i) => {
      const [deadline, cutoff] = deadlines[random(deadlines.length)];
      return {...task(`t${i}`, 1 + random(4), deadline, !!random(2)), cutoff};
    });
    const windows = [], busy = [], eligible = [];
    for (let day = 0; day < 2; day++) {
      for (let offset = 0; offset < 4; offset++) {
        const start = 540 + offset, interval = {date: dates[day], start, end: start + 1};
        const open = random(4) !== 0, blocked = random(4) === 0;
        if (open) windows.push(interval);
        if (open && random(3) === 0) windows.push({...interval});
        if (blocked) {
          busy.push(random(2) ? interval : {day: (tinyNow.getDay() + day) % 7, start, end: start + 1});
        }
        if (open && !blocked && (day || offset >= partial)) eligible.push({day, start, time: day * 1440 + start});
      }
    }
    const pinSlot = random(2) && eligible[random(eligible.length || 1)];
    const owners = pinSlot ? tinyTasks.map((_, i) => i).filter(i => pinSlot.time < tinyTasks[i].cutoff) : [];
    const fixed = pinSlot ? {...pinSlot, owner: [...owners, -1][random(owners.length + 1)]} : null;
    const pinId = fixed && (tinyTasks[fixed.owner]?.id ?? 'fixed');
    const pinned = fixed ? [{id: pinId, label: pinId, date: dates[fixed.day], start: fixed.start, end: fixed.start + 1,
      reservation: fixed.owner < 0}] : [];
    const priority = tinyTasks.map((_, i) => i).sort((a, b) =>
      tinyTasks[a].cutoff - tinyTasks[b].cutoff || Number(tinyTasks[b].review) - Number(tinyTasks[a].review));
    const candidates = eligible.filter(slot => slot.time !== fixed?.time);
    const best = bestAllocation(candidates, tinyTasks, priority, cap, fixed);
    const result = allocate({windows, busy, cap, pinned, tasks: tinyTasks.map(({cutoff, ...input}) => input)}, tinyNow);
    const counts = tinyTasks.map(() => 0), used = [0, 0], seen = new Set();
    for (const block of result.blocks) {
      const day = dates.indexOf(block.date), owner = tinyTasks.findIndex(t => t.id === block.id);
      assert.ok(day >= 0 && block.end > block.start, `trial ${trial}: invalid block`);
      for (let m = block.start; m < block.end; m++) {
        const time = day * 1440 + m;
        assert.ok(eligible.some(slot => slot.time === time) && !seen.has(time), `trial ${trial}: unavailable minute`);
        assert.ok(owner >= 0 ? time < tinyTasks[owner].cutoff : time === fixed?.time && block.id === pinId);
        if (time === fixed?.time) assert.equal(block.id, pinId);
        if (owner >= 0) counts[owner]++;
        used[day]++;
        seen.add(time);
      }
    }
    if (fixed) assert.ok(seen.has(fixed.time), `trial ${trial}: missing pin`);
    assert.ok(used.every(n => n <= cap), `trial ${trial}: cap exceeded`);
    assert.deepEqual(counts, best, `trial ${trial}: feasible allocation`);
    assert.deepEqual(result.missing, priority.filter(i => best[i] < tinyTasks[i].minutes).map(i => ({
      id: tinyTasks[i].id, label: tinyTasks[i].label, minutes: tinyTasks[i].minutes - best[i],
    })), `trial ${trial}: shortfall`);
    const capacity = [0, 1].reduce((sum, day) => sum + Math.min(cap, eligible.filter(slot => slot.day === day).length), 0);
    assert.equal(result.remaining, capacity - seen.size, `trial ${trial}: remaining capacity`);
  }
});

test('duplicate tasks are rejected and only explicit detached reservations occupy capacity', () => {
  const windows=[{date,start:540,end:542}];
  const focus=task('focus',2,date);
  const pin={id:'removed',label:'Old work',date,start:540,end:541};
  assert.throws(()=>allocate({windows,busy:[],cap:2,tasks:[focus,focus]},now),/distinct identity/);
  const base={windows,busy:[],cap:2,tasks:[focus]};
  assert.equal(allocate({...base,pinned:[pin]},now).blocks[0].id,'focus');
  const fixed=allocate({...base,pinned:[{...pin,reservation:true}]},now);
  assert.ok(fixed.blocks.some(block=>block.id==='removed'));
  assert.equal(fixed.missing[0].minutes,1);
});
