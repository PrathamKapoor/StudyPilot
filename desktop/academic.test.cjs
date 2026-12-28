'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { approveTimetable, timetablePreview, examNoticePreview, approveExamNotice, policyPreview, approvePolicy, searchAcademic, academic, studyWeek } = require('./academic.cjs');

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
  const range = timetablePreview('Course,Day,Time,Code,Room,Faculty\nAlgorithms,Monday,12:00 pm–1:15 pm,ADS,L2,Faculty A','range.csv');
  assert.deepEqual(range.rows.map(row=>[row.subject,row.start,row.end,row.code,row.room,row.faculty]),
    [['Algorithms','12:00','13:15','ADS','L2','Faculty A']]);
  assert.throws(()=>timetablePreview('Course,Day,Time\nAlgorithms,Monday,12:00 pm','bad.csv'),/both start and end/);
});

test('an exam notice correction retains its source, replaces only the approved date and rejects stale dates', () => {
  const term = {id:'term',timetable:[],subjects:[{id:'thermal',name:'Thermodynamics',code:'HT471'}],deadlines:[]};
  const file = { name:'R7.pdf', text:'[Page 1]\nR7 issued 1 April 2031. HT471 exam on 10 April 2031.' };
  const first = examNoticePreview(term,'thermal',file);
  assert.equal(first.dates[0].date,'2031-04-10');
  assert.throws(()=>approveExamNotice(term,first,{index:0,approved:false}),/approve/);
  approveExamNotice(term,first,{index:0,approved:true});
  const original = structuredClone(term.deadlines[0]);
  const corrected = examNoticePreview(term,'thermal', {name:'R8.pdf',text:'R8 issued 3 April 2031. Correction to R7. HT471 exam moved to 8 April 2031 at 18:30.'});
  assert.throws(()=>approveExamNotice(term,corrected,{index:0,approved:true}),/supersedes/);
  approveExamNotice(term,corrected,{index:0,approved:true,replace:true});
  assert.equal(term.deadlines.length,1);
  assert.equal(term.deadlines[0].id,original.id);
  assert.equal(term.deadlines[0].date,'2031-04-08');
  assert.equal(term.deadlines[0].evidence.time,'18:30');
  assert.match(term.deadlines[0].evidence.location,/R8\.pdf/);
  assert.deepEqual(term.deadlines[0].previous,[{date:original.date,evidence:original.evidence}]);
  assert.throws(()=>approveExamNotice(term,corrected,{index:0,approved:true,replace:true}),/changed/);
  assert.throws(()=>approveExamNotice(term,examNoticePreview(term,'thermal',file),{index:0,approved:true}),/superseded/);
  assert.throws(()=>examNoticePreview(term,'thermal',{name:'bad',text:'HT471 exam on 31 February 2031.'}),/clear exam/);
  assert.throws(()=>examNoticePreview(term,'thermal',{...file,truncated:true}),/shortened/);
});

test('long correction chains cannot resurrect a superseded notice and retain one active exam', () => {
  const term = {subjects:[{id:'subject',name:'Thermodynamics',code:'HT471'}],deadlines:[]};
  const draft = (i,reference) => examNoticePreview(term,'subject',{name:'exam.txt',
    text:`R${i} issued ${i} April 2031. ${reference ? `Correction to R${reference}. ` : ''}HT471 exam on ${i+10} April 2031.`});
  approveExamNotice(term,draft(1),{index:0,approved:true});
  for(let version=2;version<=11;version++) {
    approveExamNotice(term,draft(version,1),{index:0,approved:true,replace:true});
    assert.equal(term.deadlines.length,1);
  }
  assert.equal(term.deadlines[0].previous.length,8);
  assert.equal(term.deadlines[0].noticeIds.length,11);
  assert.throws(()=>approveExamNotice(term,draft(1),{index:0,approved:true}),/superseded/);
  assert.throws(()=>approveExamNotice(term,draft(5),{index:0,approved:true}),/superseded/);
});

test('UTC exam notices use the actual local calendar date when midnight is crossed', () => {
  const initialZone=process.env.TZ;
  process.env.TZ='Asia/Kolkata';
  try {
    const term = {subjects:[{id:'subject',name:'Thermodynamics',code:'HT471'}],deadlines:[]};
    const draft = examNoticePreview(term,'subject',{name:'exam.txt',
      text:'R2 issued 1 January 2031. HT471 exam on 10 January 2031 at 23:30 UTC.'});
    approveExamNotice(term,draft,{index:0,approved:true});
    assert.equal(term.deadlines[0].date,'2031-01-11');
    assert.equal(term.deadlines[0].evidence.localTime,'05:00');
    assert.equal(term.deadlines[0].evidence.originalDate,'2031-01-10');
    assert.throws(()=>examNoticePreview(term,'subject',{name:'unknown.txt',text:'HT471 exam on 11 January 2031 at 05:00 PST.'}),/time zone/);
    for(const zone of ['CET','EDT','UTC+05:30','+0530']){
      assert.throws(()=>examNoticePreview(term,'subject',{name:'unknown.txt',text:`HT471 exam on 11 January 2031 at 05:00 ${zone}.`}),/time zone/);
    }
  } finally {
    if(initialZone === undefined) delete process.env.TZ;
    else process.env.TZ=initialZone;
  }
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

test('weekly suggestions use remaining gaps, respect the daily ceiling and never schedule elapsed time',()=>{
 const term={deadlines:[],timetable:[{day:'Sunday',start:'18:22',end:'20:40'}]};
 const course={title:'Phonetics',progress:{},modules:[{lessons:[10,50].map((minutes,i)=>({id:String(i),title:'Lab '+i,minutes,requires:[]}))}]};
 const result=studyWeek(term,[course],30,new Date(2026,11,27,18,1,30));
 assert.deepEqual(result.map(({day,time,minutes})=>[day,time,minutes]),[
  ['Sunday','18:02',10],['Sunday','18:12',10],['Sunday','20:40',10],['Monday','17:00',30]]);
 const evening=studyWeek(term,[course],30,new Date(2026,11,27,21,0));
 assert.equal(evening[0].day,'Monday');
 assert.equal(evening.filter(b=>b.day==='Monday').reduce((sum,b)=>sum+b.minutes,0),30);
});

test('custom daytime windows exclude holidays, exams, fixed classes and invalid times',()=>{
 const term={deadlines:[{date:'2026-12-27',kind:'Holiday'},{date:'2026-12-28',kind:'Exam'}],
   timetable:[{day:'Tuesday',start:'09:00',end:'09:20'}]};
 const course={title:'History',progress:{},modules:[{lessons:[{id:'a',title:'Trade',minutes:30,requires:[]}]}]};
 const plan=window=>studyWeek(term,[course],30,new Date(2026,11,27,8),window);
 const blocks=plan({start:'09:00',end:'09:40'});
 assert.deepEqual(blocks.map(b=>[b.day,b.time,b.minutes]),[['Tuesday','09:20',20],['Wednesday','09:00',10]]);
 for(const start of ['25:00','09:40','12:30',''])assert.throws(()=>plan({start,end:'09:40'}),/window/);
});
