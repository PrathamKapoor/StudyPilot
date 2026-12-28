'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {registerStudent} = require('./student.cjs');
const {localDate} = require('../webchat/src/semester.js');

test('desktop plan acceptance rejects stale previews and invalidates plans when course deadlines change', async t => {
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'student-plan-'));
 t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const handlers=new Map();
 registerStudent({handle:(name,fn)=>handlers.set(name,fn),app:{getPath:()=>root},win:{},dialog:{},shell:{}});
 const command=handlers.get('student');
 await command('create',{name:'Synthetic learner',passphrase:'Temporary study phrase'});
 const tomorrow=new Date();tomorrow.setDate(tomorrow.getDate()+1);
 const target=localDate(tomorrow);
 const draft=await command('draft',{topic:'Python',minutes:20,deadline:target});
 const initial=await command('plan-draft',draft);
 assert.ok(initial.days.length);
 assert.ok(initial.days.every(day=>day.date<=target));
 await command('course-save',draft);
 const preview=await command('plan',{courseId:draft.id});
 await assert.rejects(command('plan-accept',{courseId:draft.id,minutes:20,preview:'[]'}),/available study time changed/i);
 let state=await command('plan-accept',{courseId:draft.id,minutes:20,preview:JSON.stringify(preview.days)});
 assert.equal(state.courses[0].timetable.invalidated,undefined);
 state=await command('progress',{courseId:draft.id,lessonId:draft.modules[0].lessons[0].id,field:'complete',value:true});
 assert.equal(state.courses[0].timetable.invalidated,undefined); // Reading alone does not change assessed work.
 state=await command('progress',{courseId:draft.id,lessonId:draft.modules[0].lessons[0].id,field:'reset-assessment'});
 assert.equal(state.courses[0].timetable.invalidated,true);
 const refreshed=await command('plan',{courseId:draft.id});
 state=await command('plan-accept',{courseId:draft.id,minutes:20,preview:JSON.stringify(refreshed.days)});
 tomorrow.setDate(tomorrow.getDate()+1);
 state=await command('course-save',{...draft,deadline:localDate(tomorrow)});
 assert.equal(state.courses[0].timetable.invalidated,true);
});
