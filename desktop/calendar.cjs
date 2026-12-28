'use strict';
const { randomUUID } = require('node:crypto');
const { allocate, availability, propose, describe, localDate } = require('../webchat/src/semester.js');
const { days } = require('./academic.cjs');

function academicSchedule(data,now) {
  const terms = (data.academic?.semesters || []).filter(term => !term.archived);
  const minute = value => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
  const zone = new Intl.DateTimeFormat().resolvedOptions().timeZone;
  const examTime = row => {
    if (typeof row.evidence?.localTime === 'string') return row.evidence.localTime;
    const {time,zone:printedZone} = row.evidence || {};
    if (!time || (printedZone && !(
      printedZone==='IST' && ['Asia/Kolkata','Asia/Calcutta'].includes(zone) ||
      ['UTC','GMT'].includes(printedZone) && ['UTC','Etc/UTC','GMT'].includes(zone)
    ))) return '';
    return time.padStart(5,'0');
  };
  const busy = terms.flatMap(term => term.timetable.map(row => ({
    day: (days.indexOf(row.day) + 1) % 7, start: minute(row.start), end: minute(row.end)
  })));
  for (const row of terms.flatMap(term=>term.deadlines || [])) {
    if (row.kind === 'Holiday' || row.kind === 'Exam' && row.evidence) {
      const time = row.kind === 'Exam' ? examTime(row) : '';
      busy.push({date:row.date,start:time ? minute(time) : 0,end:1440});
    }
  }
  const overdue = new Set();
  const relevantDeadlines = (item,includeElapsed=false) => {
    const subject = item.academicSubject;
    return terms.filter(term=>term.id===subject?.semesterId)
      .flatMap(term=>(term.deadlines || []).filter(row=>row.subjectId===subject.subjectId&&(includeElapsed||row.date>=localDate(now))));
  };
  const deadline = item => {
    const dates = relevantDeadlines(item).map(row=>{
      const time = row.kind==='Exam' ? examTime(row) : '';
      return time ? row.date+'T'+time : row.date;
    });
    if (item.deadline && item.deadline < localDate(now)) overdue.add(item.title);
    const current = localDate(now)+'T'+String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0');
    return [item.deadline, ...dates].filter(date=>date && (date.includes('T') ? date>current : date>=localDate(now)))
      .sort((a,b)=>(a.length===10?a+'T24:00':a).localeCompare(b.length===10?b+'T24:00':b))[0];
  };
  return {busy,overdue,relevantDeadlines,examTime,deadline};
}

function previewConstraints(data,course,now = new Date()){
  const {busy,deadline,relevantDeadlines}=academicSchedule(data,now);
  const calendar=course.calendar;
  const windows=calendar?.windows||(course.studyWindows?availability(course.studyWindows):undefined);
  const fixed=[...(calendar?.result?.blocks || [])];
  for(const other of data.courses){
    if(other.id===course.id||other.timetable?.invalidated||other.timetable?.assumedWindows!==false)continue;
    for(const day of other.timetable.days||[]){
      for(const item of day.items)fixed.push({date:day.date,start:item.start,end:item.end});
    }
  }
  const lastApproved=relevantDeadlines(course,true).map(row=>row.date).sort().at(-1);
  return {windows,busy:[...busy,...fixed],deadline:deadline(course)||course.deadline||lastApproved};
}

function commit(data, course, input, now = new Date()) {
  const windows = availability(input.windows);
  if (!windows.length || windows.some(w => w.date < localDate(now))) throw Error('Add a current or future study window.');
  const {busy,overdue,relevantDeadlines,examTime,deadline}=academicSchedule(data,now);
  const tasks = [];
  for (const other of data.courses) {
    if (other.id === course.id) continue;
    const next = other.modules.flatMap(m => m.lessons).find(l => !other.progress[l.id]?.complete);
    if (next) tasks.push({id:other.id, label:other.title+' · '+next.title, minutes:next.minutes, deadline:deadline(other)});
  }
  const citedExam = relevantDeadlines(course).find(row=>row.evidence &&
    [row.date,row.date+'T'+examTime(row)].includes(deadline(course)));
  const examCitation = citedExam ? `Approved exam ${citedExam.date} · ${citedExam.evidence.location}` : '';
  const plan = {windows, busy, tasks, cap:course.minutes, target:deadline(course), input:input.windows, examCitation};
  const result = allocate(plan, now);
  const notice = overdue.size ? 'Past target omitted · '+[...overdue].join(', ')+'\n' : '';
  course.calendar = {...plan, result, notice, summary:notice+describe(result)};
  course.studyWindows=input.windows;
  markTimetableInvalid(course);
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
      evidence:[lesson.title,lesson.locator,lesson.quiz.explanation,before.examCitation].filter(Boolean).join(' · ')};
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

function markTimetableInvalid(course) {
  if(course.timetable?.days.some(day=>day.date))course.timetable.invalidated=true;
}

function invalidate(data,dated=false) {
  for (const course of data.courses) {
    delete course.calendar;
    delete course.revision;
    if(dated)markTimetableInvalid(course);
  }
}
module.exports = {commit, checkpoint, decide, invalidate, previewConstraints};
