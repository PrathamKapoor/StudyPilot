'use strict';
const { randomUUID, createHash } = require('node:crypto');
const { text } = require('./learning.cjs');
const { records } = require('../webchat/src/facts.js');
const { localDate, validDay } = require('../webchat/src/semester.js');

const profileFields = ['preferredName', 'university', 'college', 'programme', 'specialization', 'year', 'semester',
  'goals', 'language', 'style', 'availability', 'proficiency', 'accessibility'];
const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const normalized = value => value.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
const hash = value => createHash('sha256').update(value).digest('hex').slice(0, 20);
const academic = data => data.academic ||= { version: 1, learner: {}, semesters: [], sessions: [], memories: [], disabledMemory: false };
const semester = (data, id) => {
  const row = academic(data).semesters.find(item => item.id === id);
  if (!row) throw Error('Semester unavailable.');
  return row;
};
const subject = (term, id) => {
  const row = term.subjects.find(item => item.id === id);
  if (!row) throw Error('Subject unavailable.');
  return row;
};
function saveLearner(data, fields) {
  const learner = academic(data).learner;
  for (const key of profileFields) if (typeof fields[key] === 'string') learner[key] = text(fields[key], 300);
}
function saveSemester(data, fields) {
  const records = academic(data).semesters;
  const current = fields.id ? semester(data, fields.id) : null;
  if (!current && records.length >= 24) throw Error('Archive records externally before adding more semesters.');
  const patch = Object.fromEntries(['title', 'university', 'college', 'programme', 'specialization', 'year', 'term']
    .map(key => [key, text(fields[key] || '', 150, key === 'title')]));
  if (current) Object.assign(current, patch);
  else records.push({ ...patch, id: randomUUID(), archived: false, subjects: [], timetable: [], versions: [], deadlines: [] });
}

const monthNames = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function explicitNoticeDate(value) {
  const checked = iso => { try { validDay(iso); return iso; } catch { return ''; } };
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return checked(value);
  const forward = /^(\d{1,2}) ([a-z]+) (\d{4})$/i.exec(value);
  const reverse = /^([a-z]+) (\d{1,2}),? (\d{4})$/i.exec(value);
  if (!forward && !reverse) return '';
  const [, day, month, year] = forward || [null, reverse[2], reverse[1], reverse[3]];
  const index = monthNames.indexOf(month.slice(0, 3).toLowerCase());
  if (index < 0) return '';
  const iso = `${year}-${String(index + 1).padStart(2, '0')}-${day.padStart(2, '0')}`;
  return checked(iso);
}
function localNoticeMoment(date, time, printedZone) {
  if (!time) return { date, time:'' };
  const clock = time.padStart(5,'0');
  if (!printedZone) return { date,time:clock };
  const zone = printedZone.toUpperCase();
  if (zone==='IST' && ['Asia/Kolkata','Asia/Calcutta'].includes(Intl.DateTimeFormat().resolvedOptions().timeZone)) {
    return { date,time:clock };
  }
  if (!['UTC','GMT'].includes(zone)) return null;
  const instant = new Date(date+'T'+clock+':00Z');
  if (!Number.isFinite(+instant)) return null;
  const pad = value => String(value).padStart(2,'0');
  return {date:localDate(instant),time:pad(instant.getHours())+':'+pad(instant.getMinutes())};
}
function noticeIds(row) {
  return [...new Set([...(row.noticeIds || []), row.evidence?.notice,
    ...(row.previous || []).map(item=>item.evidence?.notice)].filter(Boolean))];
}
function examNoticePreview(term, subjectId, material) {
  const course = subject(term, subjectId);
  const code = course.code.toUpperCase().replace(/[- ]/g, '');
  if (!code) throw Error('The selected subject needs a course code before importing an exam notice.');
  if (material.truncated) throw Error('The notice was shortened during extraction. Import the relevant pages without truncating them.');
  const source = { label: text(material.name, 150, true), text: text(material.text, 45000, true) };
  const dates = records([source]).flatMap(row => {
    if (row.type !== 'exam' || row.subject !== code || row.uncertain) return [];
    const originalDate = explicitNoticeDate(row.value);
    if (!originalDate) return [];
    // Numeric offsets and named zones outside the supported policy need local-time review.
    if (/\b(?:\d{1,2}:\d{2}|UTC|GMT)\s*[+-](?:\d{4}|\d{1,2}(?::\d{2})?)\b/i.test(row.text)) return [];
    const printedZone = row.zone || row.text.match(/\b(?:EDT|CDT|CST|MDT|MST|PDT|CET|CEST|EET|EEST|BST|JST|KST|AEST|AEDT|NZST|NZDT)\b/i)?.[0]
      || (/\b\d{1,2}:\d{2}\s*Z\b/i.test(row.text) ? 'UTC' : '');
    const moment = localNoticeMoment(originalDate,row.time,printedZone);
    if (!moment) return [];
    return [{ ...moment, localTime:moment.time, originalDate, originalTime:row.time || '',
      originalZone:printedZone.toUpperCase(), notice:row.notice.slice(0,40),
      issued:explicitNoticeDate(row.issued || ''), supersedes:row.supersedes?.slice(0,40) || '',
      location:row.location, quote:row.text.slice(0,600) }];
  });
  if (!dates.length || dates.length > 12) throw Error('Select a clear exam notice for this subject. Enter the local date manually if the file uses an unclear time zone.');
  const current = term.deadlines.filter(row => row.kind === 'Exam' && row.subjectId === course.id);
  return { subjectId: course.id, subjectName: course.name, dates, current,
    revision: JSON.stringify(current.map(row => [row.id, row.date, row.evidence?.notice])) };
}
function approveExamNotice(term, preview, input) {
  if (input.approved !== true || !Number.isInteger(input.index) || !preview.dates[input.index]) {
    throw Error('Select and explicitly approve one dated exam notice.');
  }
  const current = term.deadlines.filter(row => row.kind === 'Exam' && row.subjectId === preview.subjectId);
  if (preview.revision !== JSON.stringify(current.map(row => [row.id, row.date, row.evidence?.notice]))) {
    throw Error('The exam calendar changed. Reopen the notice and review the current dates.');
  }
  const selected = preview.dates[input.index];
  if (selected.notice && current.some(row=>row.evidence?.notice!==selected.notice&&noticeIds(row).includes(selected.notice))) {
    throw Error('A confirmed correction has already superseded this notice.');
  }
  const existing = current.find(row => selected.notice && selected.notice === row.evidence?.notice);
  if (existing) {
    if (selected.date === existing.date && selected.localTime === (existing.evidence?.localTime ?? existing.evidence?.time)) return false;
    throw Error('This notice number already has a different approved date or time. Obtain a distinct correction notice.');
  }
  const latest = current.filter(row => selected.supersedes && noticeIds(row).includes(selected.supersedes));
  if (latest.length > 1) throw Error('More than one existing exam uses that notice number. Resolve the duplicates first.');
  const replaced = latest[0];
  if (replaced?.evidence?.issued && selected.issued && selected.issued < replaced.evidence.issued) {
    throw Error('This correction predates the currently approved notice.');
  }
  if (replaced && input.replace !== true) throw Error('Confirm that this notice supersedes the approved exam date.');
  if (!replaced && term.deadlines.length >= 200) throw Error('Remove an old calendar item before adding another.');
  const revisions = [...new Set([...(replaced ? noticeIds(replaced) : []),selected.notice].filter(Boolean))];
  if (revisions.length > 200) throw Error('This examination already holds 200 notice IDs. Review the record manually.');
  const {date, ...evidence} = selected;
  const row = { id: replaced?.id || randomUUID(), title: `${preview.subjectName} exam`.slice(0,150),
    date, kind: 'Exam', subjectId: preview.subjectId, evidence, noticeIds:revisions,
    previous: replaced ? [...(replaced.previous || []), {date:replaced.date,evidence:replaced.evidence}].slice(-8) : [] };
  if (replaced) Object.assign(replaced,row);
  else term.deadlines.push(row);
  return true;
}
function parseCsv(value) {
  const { csvRows, timetable } = require('../webchat/src/timetable.js');
  const rows = csvRows(value);
  const invalid = rows.find(row => row.invalid);
  if (invalid) throw Error('Invalid or unclosed CSV quotation at row ' + invalid.line + '.');
  const parsed = timetable(value);
  if (!parsed) {
    throw Error('Use CSV headings Subject or Course, Day, and either Start and End or a Time range.');
  }
  if (parsed.errors.length) throw Error(parsed.errors.join('. '));
  const format = minute => String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');
  return parsed.entries.map(({row,start,end})=>({
    ...Object.fromEntries(parsed.headers.map((key,index)=>[key,row.fields[index]])),start:format(start),end:format(end),
  }));
}
function parseIcs(value) {
  const rows = [];
  for (const event of value.replace(/\r?\n[ \t]/g, '').matchAll(/BEGIN:VEVENT\r?\n([\s\S]*?)\r?\nEND:VEVENT/g)) {
    const entry = event[1];
    const property = name => entry.match(new RegExp('^' + name + '(?:;[^:\\n]*)?:([^\\r\\n]+)', 'm'))?.[1];
    const start = property('DTSTART'), end = property('DTEND');
    const rule = property('RRULE');
    const pattern = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})\d{2}$/;
    const time = start?.match(pattern), finish = end?.match(pattern);
    if (!time || !finish || time[0].slice(0, 8) !== finish[0].slice(0, 8) || !rule || !/^FREQ=WEEKLY(?:;BYDAY=(?:MO|TU|WE|TH|FR|SA|SU))?$/.test(rule)
      || /^DT(?:START|END);/m.test(entry) || /^EXDATE|^RDATE|^RECURRENCE-ID/m.test(entry)) {
      throw Error('This calendar contains a recurrence or timezone that needs manual review. Use the timetable CSV template.');
    }
    const date = new Date(Date.UTC(Number(time[1]), Number(time[2]) - 1, Number(time[3])));
    const day = days[(date.getUTCDay() + 6) % 7];
    if (rule.includes('BYDAY=') && !day.toUpperCase().startsWith(rule.slice(-2))) throw Error('The event start does not match its recurring weekday.');
    rows.push({ subject: property('SUMMARY'), room: property('LOCATION'), day, start: time[4] + ':' + time[5], end: finish[4] + ':' + finish[5] });
  }
  return rows;
}
const clock = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
function cleanTimetable(rows) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 180) throw Error('A timetable needs 1 to 180 weekly entries.');
  return rows.map((row, index) => {
    const day = days.find(value => value.toLowerCase() === String(row.day).toLowerCase() ||
      value.slice(0, 3).toLowerCase() === String(row.day).toLowerCase());
    if (!day || !clock.test(row.start) || !clock.test(row.end) || row.start >= row.end) {
      throw Error('Entry ' + (index + 1) + ' needs a weekday and a valid start and end (24-hour HH:MM).');
    }
    const fields = Object.fromEntries(['subject', 'code', 'faculty', 'room', 'type', 'batch', 'elective']
      .map(key => [key, text(row[key] || '', 150, key === 'subject')]));
    return { ...fields, day, start: row.start, end: row.end, confidence: fields.code ? 'identified' : 'review subject code' };
  });
}
function timetablePreview(value, name) {
  const original = text(value, 45000, true);
  const parsePdf = input => {
    const extracted = [];
    for (const line of input.split(/\r?\n/)) {
      const match = line.match(/^\s*(Mon(?:day)?|Tue(?:sday)?|Wed(?:nesday)?|Thu(?:rsday)?|Fri(?:day)?|Sat(?:urday)?|Sun(?:day)?)\s+(\d\d:\d\d)\s*[-–—]\s*(\d\d:\d\d)\s+(.+?)\s*$/i);
      if (match) extracted.push({ day: match[1], start: match[2], end: match[3], subject: match[4] });
    }
    if (!extracted.length) throw Error('This PDF does not contain recognizable weekday and time rows. Enter the timetable from the source or import its CSV export.');
    return extracted;
  };
  const rows = cleanTimetable(/\.ics$/i.test(name) ? parseIcs(original) : /\.pdf$/i.test(name) ? parsePdf(original) : parseCsv(original));
  return { rows, conflicts: conflicts(rows) };
}
function conflicts(rows) {
  const pairs = [];
  for (const [i, first] of rows.entries()) {
    for (let j = i + 1; j < rows.length; j++) {
      const second = rows[j];
      if (first.day === second.day && first.start < second.end && second.start < first.end) pairs.push([i + 1, j + 1]);
    }
  }
  return pairs;
}
function approveTimetable(term, input) {
  if (input.approve !== true) throw Error('Review the extracted timetable first.');
  const rows = cleanTimetable(input.rows);
  if (conflicts(rows).length && input.acceptConflicts !== true) throw Error('Resolve or explicitly accept timetable clashes.');
  const seen = new Set(), entries = [];
  for (const row of rows) {
    const code = normalized(row.code), name = normalized(row.subject);
    let current = term.subjects.find(item => code && normalized(item.code) === code);
    current ||= term.subjects.find(item => normalized(item.name) === name && (!code || !item.code));
    if (!current) {
      if (term.subjects.length >= 80) throw Error('This semester already has 80 subjects.');
      current = { id: randomUUID(), code: row.code, name: row.subject, policies: [], books: [], notes: [] };
      term.subjects.push(current);
    } else if (code) current.code = row.code;
    const id = hash([current.id, row.day, row.start, row.end, normalized(row.batch)].join('|'));
    if (!seen.has(id)) entries.push({ ...row, id, subjectId: current.id, recurrence: 'weekly' });
    seen.add(id);
  }
  if (JSON.stringify(entries) !== JSON.stringify(term.timetable)) {
    term.versions.unshift({ id: randomUUID(), saved: Date.now(), entries });
    term.versions.length = Math.min(term.versions.length, 8);
    term.timetable = entries;
  }
}
const policyKeys = new Map(Object.entries({ credits: 'credits', 'course code': 'code', objectives: 'objectives',
  outcomes: 'outcomes', prerequisites: 'prerequisites', modules: 'modules', 'teaching hours': 'hours',
  'assessment weightage': 'weightage', examinations: 'examinations', assignments: 'assignments',
  attendance: 'attendance', practicals: 'practicals', textbooks: 'textbooks', references: 'references' }));
function policyPreview(content, filename) {
  const value = text(content, 45000, true), name = text(filename, 150, true);
  const document = { id: hash(name + '\n' + value), name };
  const fields = [];
  let last, section, offset = 0;
  for (const [i, line] of value.split(/\r?\n/).entries()) {
    const locator = line.match(/^\[(Page \d+|Document)\]$/);
    if (locator) { section = locator[1]; offset = i + 1; last = null; continue; }
    const header = line.match(/^\s*([\w ]{2,48}):\s*(.*)$/);
    const key = header && policyKeys.get(normalized(header[1]));
    if (key) {
      last = { key, value: header[2].trim(),
        location: section ? section + ' · extracted line ' + (i + 1 - offset) : 'Extracted line ' + (i + 1), confidence: 'review' };
      fields.push(last);
    } else if (last && !header && line.trim()) last.value += '\n' + line.trim();
    else if (header) last = null;
  }
  return { document, fields: fields.filter(row => row.value.trim()).slice(0, 40).map(row => ({ ...row, value: row.value.trim().slice(0, 2500) })) };
}
function approvePolicy(record, preview, edits) {
  if (!Array.isArray(edits) || !edits.length || edits.length > 40) throw Error('No recognized policy fields to approve.');
  const fields = edits.map(({ index, value }) => {
    if (!Number.isInteger(index) || !preview.fields[index]) throw Error('Review a field from this document.');
    const original = preview.fields[index];
    return { ...original, value: text(value, 2500, true), confidence: value === original.value ? 'approved extraction' : 'learner corrected' };
  });
  record.policies.unshift({ ...preview, fields, approved: Date.now() });
  record.policies.length = Math.min(record.policies.length, 8);
  for (const field of fields.filter(row => row.key === 'textbooks' || row.key === 'references')) {
    for (const line of field.value.split('\n')) {
      const title = line.replace(/^[-*\d.)\s]+/, '').trim();
      if (!title || record.books.some(book => normalized(book.title) === normalized(title)) || record.books.length >= 80) continue;
      record.books.push({ id: randomUUID(), title: title.slice(0, 250), classification: field.key === 'textbooks' ? 'primary' : 'supplementary',
        provenance: { document: preview.document, location: field.location } });
    }
  }
}
function searchAcademic(data, query) {
  const store = academic(data);
  if (store.disabledMemory) return [];
  const tokens = normalized(text(query, 120, true)).split(/[^\p{L}\p{N}]+/u).filter(word => word.length > 1);
  if (!tokens.length) return [];
  const records = store.semesters.flatMap(term => term.subjects.flatMap(row => [
    ...row.policies.slice(0, 1).flatMap(policy => policy.fields.map(field => ({
      title: row.name + ' · ' + field.key, value: field.value, source: policy.document.name + ' · ' + field.location,
    }))),
    ...row.books.map(book => ({ title: book.title, value: [book.authors, book.notes, book.reference?.text].filter(Boolean).join('\n'), source: row.name })),
  ])).concat(store.memories.filter(row => row.enabled).map(row => ({ ...row, source: 'Learner-approved local memory' })));
  return records.map(row => ({ ...row, score: tokens.filter(word => normalized(row.title + ' ' + row.value).includes(word)).length }))
    .filter(row => row.score).sort((a, b) => b.score - a.score).slice(0, 12).map(row => ({ ...row, value: row.value.slice(0, 650) }));
}
function studyWeek(term, courses, minutes = 30, now = new Date(), window = {start:'17:00',end:'21:00'}) {
  if (!window || !clock.test(window.start) || !clock.test(window.end) || window.start >= window.end)
    throw Error('Choose a valid study window with an end later on the same day.');
  const time = value => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
  const opens = time(window.start), closes = time(window.end);
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const topics = courses.filter(course => !course.academicSubject || course.academicSubject.semesterId === term.id)
    .flatMap(course => course.modules.flatMap(module => module.lessons.filter(lesson => {
    const progress = course.progress[lesson.id];
    return (!progress?.complete || progress.reviewAt <= now.getTime()) && lesson.requires.every(id => course.progress[id]?.complete);
  }).map(lesson => {
    const progress = course.progress[lesson.id], last = progress?.attempts?.at(-1);
    const upcoming = course.academicSubject && term.deadlines.find(row => {
      const daysLeft = (new Date(row.date + 'T23:59:59') - now) / 86400000;
      return row.subjectId === course.academicSubject.subjectId && row.kind !== 'Holiday' && daysLeft >= 0 && daysLeft <= 7;
    });
    const adjustment = progress?.timingFeedback === 'more-time' ? 5 : progress?.timingFeedback === 'less-time' ? -5 : 0;
    const spent = Math.floor((progress?.studySeconds || 0) / 60);
    return { title: course.title + ' · ' + lesson.title, minutes: Math.max(5, lesson.minutes + adjustment - (progress?.complete ? 0 : spent)),
      priority: Number(!!upcoming) * 4 + Number(progress?.reviewAt <= now.getTime()) * 3 + Number(last?.correct === false) * 2 + Number(progress?.difficulty === 'Hard'),
      reason: [upcoming && 'upcoming ' + upcoming.kind.toLowerCase(), progress?.reviewAt <= now.getTime() && 'revision due', last?.correct === false && 'retry checkpoint',
        progress?.difficulty === 'Hard' && 'rated hard'].filter(Boolean).join(', ') || 'next available lesson' };
  }))).sort((a, b) => b.priority - a.priority);
  const blocks = [];
  for (let i = 0; i < 7; i++) {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const iso = [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(value => String(value).padStart(2, '0')).join('-');
    if (term.deadlines.some(row => row.date === iso && ['Exam','Holiday'].includes(row.kind))) continue;
    const day = days[(date.getDay() + 6) % 7];
    const busy = term.timetable.filter(row => row.day === day);
    const elapsed = now.getHours()*60 + now.getMinutes() + Number(!!(now.getSeconds() || now.getMilliseconds()));
    let slot = Math.max(opens, i === 0 ? elapsed : 0);
    let remaining = minutes;
    const conflicts = busy.map(row => [time(row.start), time(row.end)]).sort((a,b)=>a[0]-b[0]);
    // Walk free intervals once. A short lesson can share the daily allowance with another course.
    for (const [from, until] of [...conflicts, [closes, closes]]) {
      const end = Math.min(from, closes);
      while (topics.length && slot < end && remaining > 0) {
        const topic = topics[0], duration = Math.min(remaining, topic.minutes, end-slot);
        const hhmm = String(Math.floor(slot / 60)).padStart(2, '0') + ':' + String(slot % 60).padStart(2, '0');
        blocks.push({ day, time: hhmm, minutes: duration, title: topic.title, reason: topic.reason });
        topic.minutes -= duration;
        if (topic.minutes <= 0) topics.shift();
        remaining -= duration;
        slot += duration;
      }
      slot = Math.max(slot, until);
      if (!remaining || !topics.length || slot >= closes) break;
    }
  }
  return blocks;
}
module.exports = { profileFields, days, academic, semester, subject, saveLearner, saveSemester, timetablePreview,
  approveTimetable, examNoticePreview, approveExamNotice, policyPreview, approvePolicy, searchAcademic, studyWeek };
