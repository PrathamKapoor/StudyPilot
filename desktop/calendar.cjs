'use strict';
const { randomUUID } = require('node:crypto');
const { allocate, availability, propose, describe, localDate } = require('../webchat/src/semester.js');
const { days } = require('./academic.cjs');

function commit(data, course, input, now = new Date()) {
  const windows = availability(input.windows);
  if (!windows.length || windows.some(w => w.date < localDate(now))) throw Error('Add a current or future study window.');
  const terms = (data.academic?.semesters || []).filter(term => !term.archived);
  const minute = value => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
  const busy = terms.flatMap(term => term.timetable.map(row => ({
    day: (days.indexOf(row.day) + 1) % 7, start: minute(row.start), end: minute(row.end)
  })));
  const overdue = new Set();
  const deadline = item => {
    const subject = item.academicSubject;
    const dates = terms.filter(term => term.id === subject?.semesterId)
      .flatMap(term => term.deadlines.filter(d => d.subjectId === subject.subjectId && d.date >= localDate(now)).map(d => d.date));
    if (item.deadline && item.deadline < localDate(now)) overdue.add(item.title);
    return [item.deadline, ...dates].filter(date=>date && date>=localDate(now)).sort()[0];
  };
  const tasks = [];
  for (const other of data.courses) {
    if (other.id === course.id) continue;
    const next = other.modules.flatMap(m => m.lessons).find(l => !other.progress[l.id]?.complete);
    if (next) tasks.push({id:other.id, label:other.title+' · '+next.title, minutes:next.minutes, deadline:deadline(other)});
  }
  const plan = {windows, busy, tasks, cap:course.minutes, target:deadline(course), input:input.windows};
  const result = allocate(plan, now);
  const notice = overdue.size ? 'Past target omitted · '+[...overdue].join(', ')+'\n' : '';
  course.calendar = {...plan, result, notice, summary:notice+describe(result)};
  delete course.revision;
  // Recover the most recent unresolved miss even when availability came later.
  const missed = (course.modules||[]).flatMap(m=>m.lessons)
    .filter(l=>l.quiz && course.progress?.[l.id]?.attempts?.at(-1)?.correct===false)
    .sort((a,b)=>course.progress[b.id].attempts.at(-1).at-course.progress[a.id].attempts.at(-1).at)[0];
  if (missed) checkpoint(course,missed,course.progress[missed.id],now);
}

function checkpoint(course, lesson, record, now = new Date()) {
  if (!course.calendar?.tasks) return;
  const last = record.attempts.at(-1);
  if (last.correct) {
    if (course.revision?.lessonId === lesson.id && !course.revision.applied) delete course.revision;
    return;
  }
  const before = course.calendar;
  delete course.revision;
  try {
    const after = propose(before, {id:randomUUID(), topic:lesson.title, deadline:before.target,
      misses:record.attempts.length-1-record.attempts.findLastIndex(a => a.correct)}, now);
    after.summary = (before.notice||'')+describe(after.result);
    course.revision = {lessonId:lesson.id, before, after, applied:false,
      evidence:[lesson.title,lesson.locator,lesson.quiz.explanation].filter(Boolean).join(' · ')};
  } catch {
    course.calendar = {input:before.input, summary:'Recommit your availability to replace expired deadlines.'};
  }
}

function decide(course, choice) {
  const edit = course.revision;
  if (!edit || !['Apply','Decline','Undo','Reconsider'].includes(choice)) throw Error('No such revision.');
  if (choice === 'Apply' && course.minutes !== edit.after.cap) throw Error('Daily limit changed. Recommit your availability.');
  if (choice === 'Apply' && !edit.declined) edit.applied = true;
  if (choice === 'Undo') edit.applied = false;
  if (!edit.applied) edit.declined = choice === 'Decline';
  course.calendar = edit.applied ? edit.after : edit.before;
}

function invalidate(data) {
  for (const course of data.courses) {
    delete course.calendar;
    delete course.revision;
  }
}
module.exports = {commit, checkpoint, decide, invalidate};
