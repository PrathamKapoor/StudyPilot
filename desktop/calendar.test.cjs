const test=require('node:test');
const assert=require('node:assert/strict');
const {commit,checkpoint,decide,invalidate}=require('./calendar.cjs');
const academic=require('./academic.cjs');
const {buildDraft}=require('./learning.cjs');

test('native review uses a confirmed exam time and cites its approved notice',()=>{
 const now=new Date(2031,3,6,12);
 const course={id:'course',title:'Thermodynamics',minutes:30,academicSubject:{semesterId:'term',subjectId:'s'}};
 const term={id:'term',timetable:[],deadlines:[{subjectId:'s',date:'2031-04-08',kind:'Exam',
  evidence:{time:'18:30',location:'R8.pdf · page 1'}}]};
 const data={courses:[course],academic:{semesters:[term]}};
 commit(data,course,{windows:'2031-04-08 18:15 19:00'},now);
 const lesson={id:'l',title:'Thermodynamics',locator:'Reference PDF',quiz:{explanation:'Work leaves the system.'}};
 checkpoint(course,lesson,{attempts:[{correct:false}]},now);
 assert.match(course.revision.evidence,/R8\.pdf/);
 assert.match(course.revision.after.summary,/18:15–18:30/);
});

test('quoted class and earlier work survive decline, apply, undo and serialized restore',()=>{
 const now=new Date(2031,3,6,12);
 const term={timetable:[],subjects:[],versions:[],deadlines:[]};
 const {rows}=academic.timetablePreview('Subject,Code,Day,Start,End\r\n"Planning, studio",PS311,Monday,16:00,17:00','week.csv');
 academic.approveTimetable(term,{rows,approve:true});
 const a={id:'one',title:'Testing',deadline:'2031-04-08',minutes:30};
 const b={id:'two',title:'Design',deadline:'2031-04-07',modules:[{lessons:[{title:'Draft',minutes:25,id:'draft'}]}],progress:{}};
 const data={academic:{semesters:[term]},courses:[a,b]};
 commit(data,a,{windows:'2031-04-07 16:00 17:25\n2031-04-08 14:00 14:20'},now);
 const original=structuredClone(a.calendar);
 assert.match(original.summary,/17:00–17:25 · Design/);
 checkpoint(a,{title:'Unit tests',id:'quiz',locator:'Notes',quiz:{explanation:'Check one component.'}},{attempts:[{correct:false}]},now);
 decide(a,'Decline');assert.deepEqual(a.calendar,original);
 decide(a,'Reconsider');decide(a,'Apply');
 assert.match(a.calendar.summary,/14:00–14:15 · Review Unit tests/);
 assert.match(a.calendar.summary,/17:00–17:25 · Design/);
 const restored=JSON.parse(JSON.stringify(a));
 decide(restored,'Undo');
 assert.equal(restored.calendar.summary,original.summary);
 decide(restored,'Apply');assert.equal(restored.calendar.summary,a.calendar.summary);
 invalidate(data);assert.equal(a.revision,undefined);assert.equal(a.calendar,undefined);
});

test('native local reading uses complete source evidence and abstains on a denial',()=>{
 const draft=claim=>buildDraft({topic:'Materials',goal:'Prep',level:'Beginner',minutes:25,syllabusName:'unit.txt',
  syllabus:'1. Thermodynamics\n'+claim}).modules[0].lessons[0];
 const yes=draft('Heat flows from a hotter object to a colder object.');
 assert.equal(yes.quiz.choices[yes.quiz.correct],'From hotter to colder');
 assert.match(yes.body,/unit.txt/);
 assert.equal(draft('It is wrong that heat flows from a hotter object to a colder object.').quiz,null);
});

test('miss before availability recovers despite an unrelated expired deadline',()=>{
 const now=new Date(2032,1,5,10);
 const lesson={id:'phon',title:'Phonology',minutes:15,quiz:{explanation:'Contrast sounds.'}};
 const a={id:'a',minutes:30,modules:[{lessons:[lesson]}],progress:{phon:{attempts:[{at:+now,correct:false}]}}};
 const b={id:'b',title:'Art',modules:[{lessons:[{id:'x',title:'Wash',minutes:15}]}],progress:{},deadline:'2032-02-01'};
 commit({courses:[a,b]},a,{windows:'2032-02-06 11:00 11:45'},now);
 assert.match(a.calendar.summary,/Past target omitted · Art/);
 assert.match(a.revision.evidence,/Contrast sounds/);
 a.minutes=20;
 assert.throws(()=>decide(a,'Apply'),/limit/);
 a.minutes=30;
 decide(a,'Apply');assert.match(a.calendar.summary,/Review Phonology/);
 decide(a,'Undo');assert.doesNotMatch(a.calendar.summary,/Review Phonology/);
});
