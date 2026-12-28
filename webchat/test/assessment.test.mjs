import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {applyAssessment, assessmentChoices, gradeAssessment, isAssessmentAttempt, questionId, repeatedWithFeedback, startAssessment, traceAVL, transferAssessment} from '../src/assessment.js';

const quiz={question:'Pick the best explanation',choices:['same','same','other','last'],correct:1};
function seedRandom(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;};}

test('stable choice identity survives duplicate labels, persistence, reordering and feedback',()=>{
 const attempt=startAssessment(quiz,{id:randomUUID(),random:seedRandom(22)});
 attempt.selected='choice-1';
 const saved=JSON.parse(JSON.stringify(attempt));
 assert.equal(isAssessmentAttempt(quiz,saved),true);
 assert.equal(assessmentChoices(quiz)[0].label,assessmentChoices(quiz)[1].label);
 assert.equal(gradeAssessment(quiz,saved,saved.selected).correct,true);
 assert.equal(gradeAssessment(quiz,saved,'choice-0').correct,false);
 assert.throws(()=>gradeAssessment({...quiz,correct:2},saved,saved.selected));
 assert.throws(()=>gradeAssessment(quiz,saved,'choice-9'));
 assert.notEqual(questionId(quiz),questionId({...quiz,question:'Changed evidence'}));
});

test('four and five choice answers grade by identity across many seeded shuffles',()=>{
 for(const count of [4,5]){
  const q={question:'A question',choices:Array.from({length:count},(_,i)=>String(i)),correct:2};
  const positions=Array(count).fill(0),random=seedRandom(104729);
  for(let i=0;i<10000;i++){
   const attempt=startAssessment(q,{id:randomUUID(),random});
   positions[attempt.order.indexOf('choice-2')]++;
   for(let answer=0;answer<count;answer++)assert.equal(gradeAssessment(q,attempt,'choice-'+answer).correct,answer===2);
  }
  assert.ok(positions.every(value=>Math.abs(value-10000/count)<180),JSON.stringify(positions));
 }
});

test('current understanding, assisted answers, completion and delayed retention remain separate',()=>{
 const record={passed:true,earnedCompletion:true};
 applyAssessment(record,{correct:false,assisted:false,at:100000,questionId:questionId(quiz)});
 assert.equal(record.passed,true);assert.equal(record.earnedCompletion,true);assert.equal(record.needsReview,true);
 assert.equal(record.independentAt,undefined);assert.equal(repeatedWithFeedback(record,quiz,100001),true);
 assert.equal(repeatedWithFeedback({attempts:1},quiz,100001),true);
 assert.equal(repeatedWithFeedback({attempts:[{at:100000}]},quiz,100001),true);
 assert.equal(repeatedWithFeedback({attempts:1,last:100000},quiz,100000+86400000),false);
 applyAssessment(record,{correct:true,assisted:true,at:100002,questionId:questionId(quiz)});
 assert.equal(record.independentAt,undefined);assert.equal(record.needsReview,true);
 applyAssessment(record,{correct:true,assisted:false,at:100003,questionId:questionId(quiz)});
 assert.equal(record.independentAt,100003);assert.equal(record.delayedRetentionAt,undefined);
 applyAssessment(record,{correct:true,assisted:false,at:100003+86400000,questionId:questionId(quiz)});
 assert.equal(record.delayedRetentionAt,100003+86400000);assert.equal(record.needsReview,false);
});

test('transfer questions check AVL rotation structure and a different thermodynamics application',()=>{
 const avl=transferAssessment({title:'AVL rotations',quiz:{question:'Which rotation fixes a left-left case?'}});
 const trace=traceAVL([40,20,60,10,30,25]);
 assert.equal(trace.correct,2);assert.deepEqual(trace.before,trace.after);assert.ok(Math.abs(trace.leftHeight-trace.rightHeight)<=1);
 assert.equal(avl.correct,trace.correct);assert.match(avl.explanation,/40.*20.*30/);
 const thermo=transferAssessment({title:'The first law',quiz:{question:'An insulated gas is compressed. What happens?'}});
 assert.equal(thermo.choices[thermo.correct],'+55 J');assert.match(thermo.explanation,/−30 − \(−85\)/);
 assert.equal(transferAssessment({title:'Unsupported',quiz:{question:'Test'}}),null);
});
