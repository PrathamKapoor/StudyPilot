import test from 'node:test';import assert from 'node:assert/strict';
import {catalog,flatten,makeSchedule,validateCourse,grade} from '../src/curriculum.js';
import {authoredPractice,lessonPacks,packReferences} from '../src/lesson-packs.js';
test('all original courses are valid and every lesson has an answer and explanation',()=>{for(const c of catalog){assert.equal(validateCourse(c),c);const lessons=flatten(c);assert.ok(lessons.length>=(lessonPacks.includes(c)?1:4));assert.equal(new Set(lessons.map(l=>l.id)).size,lessons.length);for(const l of lessons){assert.equal(grade(l,l.quiz.correct).passed,true);assert.equal(grade(l,(l.quiz.correct+1)%l.quiz.choices.length).passed,false)}}});
test('each authored pack provides subject-specific practice and a trusted reading link', () => {
  for (const course of lessonPacks) for (const lesson of flatten(course)) {
    const practice = authoredPractice(lesson);
    assert.ok(practice.independent && practice.guided && practice.mastery);
    assert.equal(new URL(packReferences[practice.reference][1]).protocol, 'https:');
    assert.equal(authoredPractice({...lesson, body: 'Updated by a learner.'}), null);
  }
});
test('schedule groups remaining lessons to match available time',()=>{const ls=flatten(catalog[0]);const days=makeSchedule(ls,60,{'0:0':{passed:true}});assert.equal(days.flatMap(d=>d.lessons).length,ls.length-1);assert.ok(days.every(d=>d.minutes<=60));assert.ok(days.flatMap(d=>d.lessons).every(l=>l.id!=='0:0'));});
test('long lessons keep their identity and fit the daily budget across sessions', () => {
  const lessons = [{ id: 'a', minutes: 10 }, { id: 'b', minutes: 45 },
    { id: 'c', minutes: 15 }, { id: 'd', minutes: 80 }];
  const days = makeSchedule(lessons, 20, { d: { passed: true } });
  assert.deepEqual(days.map(day => day.minutes), [10, 20, 20, 20]);
  assert.deepEqual(days.flatMap(day => day.lessons.map(
    ({ id, minutes, part, parts }) => [id, minutes, part, parts],
  )), [
    ['a', 10, undefined, undefined], ['b', 20, 1, 3], ['b', 20, 2, 3],
    ['b', 5, 3, 3], ['c', 15, undefined, undefined],
  ]);
  assert.equal(lessons[1].minutes, 45);
});
test('invalid teacher course rejects unsafe or incomplete content shapes',()=>{const c=structuredClone(catalog[0]);c.modules[0].lessons[0].quiz.correct=4;assert.throws(()=>validateCourse(c));assert.throws(()=>validateCourse({title:'bad',description:'',modules:[]}));assert.throws(()=>grade(flatten(catalog[0])[0],null));});

test('grade accepts a correct fifth answer and rejects indices beyond the available choices',()=>{
 const lesson={quiz:{choices:['A','B','C','D','E'],correct:4}};
 assert.equal(grade(lesson,4).passed,true);
 assert.equal(grade(lesson,2).passed,false);
 assert.throws(()=>grade(lesson,5),/Choose an answer/);
 assert.throws(()=>grade({quiz:{choices:['A','B'],correct:1}},2),/Choose an answer/);
});
