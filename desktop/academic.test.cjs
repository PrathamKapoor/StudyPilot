'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { approveTimetable, timetablePreview, policyPreview, approvePolicy, searchAcademic, academic, studyWeek } = require('./academic.cjs');

test('approved replacements preserve subject identity and reject unreconciled timetable conflicts', () => {
  const term = { timetable: [], subjects: [], versions: [], deadlines: [] };
  const preview = timetablePreview('Subject,Code,Day,Start,End\n"Algorithms, II",ADS,Monday,17:00,18:00\nNetworks,NET,Monday,17:30,18:30', 'term.csv');
  assert.deepEqual(preview.conflicts, [[1, 2]]);
  assert.throws(() => approveTimetable(term, { approve: true, rows: preview.rows }), /clashes/);
  assert.deepEqual(term.subjects, []);
  const rows = [preview.rows[0], { ...preview.rows[1], start: '18:00', end: '19:00' }];
  approveTimetable(term, { approve: true, rows });
  const id = term.subjects[0].id;
  approveTimetable(term, { approve: true, rows });
  assert.equal(term.versions.length, 1);
  approveTimetable(term, { approve: true, rows: [{ ...rows[0], room: '304' }, rows[1]] });
  assert.equal(term.versions.length, 2);
  assert.equal(term.subjects.length, 2);
  assert.equal(term.subjects[0].id, id);
  assert.equal(studyWeek(term, [{ title: 'Algorithms', progress: {}, modules: [{ lessons: [{ id: 'l', title: 'AVL',
    minutes: 25, requires: [] }] }] }], 30, new Date(2026, 9, 5))[0].time, '19:00');
  assert.throws(() => timetablePreview('Subject,Day,Start,End\n"Broken,Monday,17:00,18:00', 'broken.csv'), /unclosed/);
});

test('only approved policy fields and retained local memory are searchable', () => {
  const data = {};
  const preview = policyPreview('Credits: 4\r\nModules: balanced trees\r\nTextbooks: Algorithms, 4th Edition\r\nAttendance: 75%', 'policy.txt');
  const subject = { name: 'Algorithms', policies: [], books: [] };
  academic(data).semesters.push({ subjects: [subject] });
  approvePolicy(subject, preview, preview.fields.slice(0, 3).map((field, index) => ({ index, value: field.value })));
  assert.equal(subject.books[0].title, 'Algorithms, 4th Edition');
  assert.equal(subject.books[0].provenance.location, 'Extracted line 3');
  assert.equal(searchAcademic(data, 'balanced').length, 1);
  assert.equal(searchAcademic(data, 'attendance').length, 0);
  academic(data).memories = [{ title: 'Private topic', value: 'blue-otter', enabled: true }];
  assert.equal(searchAcademic(data, 'otter').length, 1);
  academic(data).memories = [];
  assert.equal(searchAcademic(data, 'otter').length, 0);
  academic(data).disabledMemory = true;
  assert.equal(searchAcademic(data, 'balanced').length, 0);
});
