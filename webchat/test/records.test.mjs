import test from 'node:test';
import assert from 'node:assert/strict';
import {labExamOrder,resolve,records} from '../src/facts.js';

test('local ordering compares quoted lab and exam dates without inventing a year',()=>{
 const question='Which comes first, the lab or the exam?';
 const source={label:'BIO203',text:'The lab is on March 12. The exam is on March 19.'};
 assert.deepEqual(labExamOrder(question,resolve(question,[source])).map(row=>[row.type,row.value]),[['lab','March 12'],['exam','March 19']]);
 for(const text of ['The lab is on March 12.','The lab might be on March 12. The exam is on March 19.',
  'The lab is on December 30. The exam is on January 2.','The lab is on February 31. The exam is on February 20.',
  'The lab is on March 12, 2031 at 23:45 UTC. The exam is on March 13, 2031 at 00:00 IST.',
  'The lab is on March 12 at 11 pm. The exam is on March 13 at 2 am.',
  'The lab is on March 12. The lab is on March 14. The exam is on March 19.']){
  assert.equal(labExamOrder(question,resolve(question,[{...source,text}])),null);
 }
});
import {meetings} from '../src/semester.js';

test('event values stay with the originating clause, including source offsets',()=>{
 const text='ECO508 exam is on March 19 at 09:30 IST and the lab is on March 12 at 11:00 IST.';
 for(const inline of [true,false]){
  const [exam,lab]=resolve((inline?text+'\n':'')+'ECO508 exam and lab?',inline?[]:[{label:'memo',text}]);
  assert.equal(exam.choice?.value,'March 19');
  assert.equal(lab.choice?.value,'March 12');
  assert.equal(lab.choice.time,'11:00');
  assert.equal(exam.choice.zone,'IST');
  assert.equal(text.slice(lab.choice.start,lab.choice.end),lab.choice.text);
  assert.equal(exam.choice.provenance,inline?'message':'attachment');
 }
});
test('distinct subjects and same day times do not overwrite one another',()=>{
 const text='Issued 9 June 2032. CH200 lab June 14 at 08:35 UTC; CH200 exam June 14 at 13:00 UTC and MA320 exam June 15 at 09:05 UTC.';
 assert.equal(resolve('CH200 exam?', [{text}])[0].choice?.time,'13:00');
 assert.equal(resolve('MA320 exam?', [{text}])[0].choice?.time,'09:05');
 assert.equal(resolve('Exam?', [{text}])[0].choice,null);
});
test('quoted CSV, BOM, escaped quotes and physical lines survive both paths',()=>{
 const text='\ufeffSubject,Code,Day,Start,End,Room\r\n\r\n"Energy, ""thermal""\r\ntransfer",HT400,Friday,12:20,13:00,"L,5"\r\nShort,HT410,Sunday,10:00,11:00,G5';
 assert.equal(meetings([{text},{text}]).length,2);
 assert.equal(meetings([{text}])[0].start,740);
 const room=resolve('HT400 room?', [{text,label:'campus'}])[0].choice;
 assert.equal(room.value,'L,5');
 assert.equal(room.name,'Energy, "thermal"\r\ntransfer');
 assert.match(room.location,/row 3/);
 assert.equal(text.slice(room.start,room.end),room.raw);
});
test('shared revision codes stay scoped to event and subject',()=>{
 const sources=[{text:'R1 issued 5 June 2030\nCH200 exam 17 June\nCH200 lab 10 June\nMA320 exam 21 June'},
 {text:'R2 issued 6 June 2030\nCorrection to R1. MA320 exam moved to 22 June.'}];
 assert.equal(resolve('CH200 exam?',sources)[0].choice?.value,'17 June');
 assert.equal(resolve('MA320 exam?',sources)[0].choice?.value,'22 June');
 assert.equal(resolve('CH200 lab?',sources)[0].choice?.value,'10 June');
});
