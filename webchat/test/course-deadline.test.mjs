import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {catalog,flatten,makeSchedule,makeDatedSchedule} from '../src/curriculum.js';
import {localDeadline,planBeforeDeadline} from '../src/semester.js';
import {courseWork} from '../src/course-work.js';

const require=createRequire(import.meta.url);
const {studyPlan,studyPlanDetails}=require('../../desktop/learning.cjs');
const {previewConstraints,invalidate}=require('../../desktop/calendar.cjs');
const now=new Date(2031,3,7,8);
const deadline='2031-04-08T20:00';
const windows=[
 {date:'2031-04-07',start:1080,end:1100},
 {date:'2031-04-08',start:1080,end:1100},
];
const lessons=['first','second','third'].map(id=>({id,title:id,minutes:20}));

test('other course committed blocks are unavailable to the current course',()=>{
 const a={id:'a',title:'A',modules:[]},b={id:'b',title:'B',modules:[]};
 const progress={b:{calendar:{result:{blocks:[{date:'2031-04-07',start:1080,end:1100}]}}}};
 const context=courseWork(a,[b],progress,now);
 const result=planBeforeDeadline([{id:'a',label:'A',minutes:20}],20,{deadline,windows,busy:context.busy,now});
 assert.equal(result.blocks[0].date,'2031-04-08');
});

test('a reservation for the current course requires review instead of duplicate scheduling',()=>{
 const a={id:'a',title:'A',modules:[]},b={id:'b',title:'B',modules:[]};
 const progress={b:{calendar:{result:{blocks:[{id:'course-a',date:'2031-04-07',start:1080,end:1100}]}}}};
 assert.match(courseWork(a,[b],progress,now).warnings.join(' '),/already reserves time/);
});

test('dated plans retain review after an assisted correct answer and honor legacy wrong counters',()=>{
 const result=makeDatedSchedule(lessons,40,{
  first:{passed:true,needsReview:true,wrong:0},second:{passed:true,wrong:1},third:{passed:true},
 },{deadline,now});
 assert.deepEqual(result.days.flatMap(day=>day.lessons.map(item=>item.id)),['first','second']);
 assert.equal(result.feasibility.requiredMinutes,30);
});

test('ordinary schedules on both surfaces stop at the deadline and retain lesson order',()=>{
 const web=makeSchedule(lessons,20,{}, {deadline,windows,now});
 const native=studyPlan({deadline,minutes:20,modules:[{lessons}]},{},+now,{windows});
 assert.deepEqual(web.flatMap(day=>day.lessons.map(lesson=>lesson.id)),['first','second']);
 assert.deepEqual(native.flatMap(day=>day.items.map(item=>item.lessonId)),['first','second']);
});

test('catalog Python and Advanced DSA previews fit only the remaining days at the chosen pace',()=>{
 for(const id of ['python','ds']){
  const course=catalog.find(row=>row.id===id);
  const schedule=makeSchedule(flatten(course),20,{}, {deadline:'2031-04-08',now});
  assert.equal(schedule.length,2);
  assert.equal(schedule.reduce((total,day)=>total+day.minutes,0),40);
 }
});

test('the same dated preview excludes busy time, stops at the exact deadline and reports the shortfall',()=>{
 const windows=[{date:'2031-04-07',start:1080,end:1140},{date:'2031-04-08',start:1080,end:1140}];
 const busy=[{date:'2031-04-07',start:1090,end:1140}];
 const options={deadline:'2031-04-08T18:15',windows,busy,now};
 const web=makeDatedSchedule(lessons,30,{},options);
 const native=studyPlanDetails({minutes:30,modules:[{lessons}]},{},+now,options);
 for(const result of [web,native]){
  assert.equal(result.feasibility.requiredMinutes,60);
  assert.equal(result.feasibility.availableMinutes,25);
  assert.equal(result.feasibility.plannedMinutes,25);
  assert.equal(result.feasibility.shortfallMinutes,35);
  assert.deepEqual(result.feasibility.blocks.map(({date,start,end})=>[date,start,end]),[
   ['2031-04-07',1080,1090],['2031-04-08',1080,1090],['2031-04-08',1090,1095],
  ]);
 }
});

test('past deadlines cannot create sessions and timezone conversion preserves the instant',()=>{
 const result=planBeforeDeadline([{id:'a',label:'One',minutes:20}],30,{deadline:'2031-04-06',now});
 assert.equal(result.expired,true);
 assert.equal(result.plannedMinutes,0);
 assert.equal(result.shortfallMinutes,20);
 assert.deepEqual(result.blocks,[]);
 const iso='2031-04-08T18:30Z',local=localDeadline(iso);
 assert.equal(+new Date(local),+new Date(iso));
 assert.throws(()=>localDeadline('2031-02-30'));
});

test('native approved dated plans preserve other fixed reservations and are invalidated after changes',()=>{
 const course={id:'a',deadline:'2031-04-08',studyWindows:'2031-04-07 18:00 19:00'};
 const other={id:'b',timetable:{assumedWindows:false,days:[{date:'2031-04-07',items:[{start:1080,end:1090}]}]}};
 const data={courses:[course,other],academic:{semesters:[]}};
 const result=previewConstraints(data,course,now);
 assert.deepEqual(result.busy,[{date:'2031-04-07',start:1080,end:1090}]);
 assert.deepEqual(result.windows,[{date:'2031-04-07',start:1080,end:1140}]);
 invalidate(data,true);
 assert.equal(other.timetable.invalidated,true);
 assert.deepEqual(previewConstraints(data,course,now).busy,[]);
});
