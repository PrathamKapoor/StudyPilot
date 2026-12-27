import test from 'node:test';
import assert from 'node:assert/strict';
import {makeCourseDraft} from '../src/planning.js';

const lesson=(topic,sources)=>makeCourseDraft({topic:'Synthetic studies',level:'Starting out',minutes:15,syllabus:topic,sources}).course.modules[0].lessons[0];
const source=(text,label='Notes')=>({label,text});

test('active and passive paraphrases ground the original checks with citations',()=>{
 for(const [topic,text,answer] of [
  ['DNA repair','After replication, mispaired bases are corrected by mismatch repair.','Mismatch repair'],
  ['DNA repair','Mismatch repair fixes mismatched bases left after DNA replication.','Mismatch repair'],
  ['Gene regulation','Transcription can be reduced by a repressor bound to an operator.','Transcription decreases'],
  ['Gene regulation','A repressor binds the operator and reduces transcription.','Transcription decreases']
 ]){
  const result=lesson(topic,[source('[Page 4]\n'+text)]);
  assert.equal(result.quiz.choices[result.quiz.correct],answer,text);
  assert.equal(result.citation,'Notes · page 4 · '+text);
 }
});

test('contradictions, negation and reversed causality abstain regardless of source order',()=>{
 for(const [topic,positive,negative] of [
  ['DNA repair','Mismatch repair corrects mispaired bases left after copying.','Mismatch repair does not correct mispaired bases left after copying.'],
  ['Gene regulation','A repressor bound to an operator can reduce transcription.','A repressor bound to an operator increases transcription.'],
 ]){
  for(const sources of [[source(positive),source(negative)],[source(negative),source(positive)]]) assert.equal(lesson(topic,sources).ungraded,true);
  assert.equal(lesson(topic,[source(negative)]).ungraded,true);
 }
 for(const text of ['Transcription reduces a repressor bound to an operator.','A repressor bound to an operator does not reduce transcription.','Mismatch repair is corrected by mispaired bases left after replication.']){
  assert.equal(lesson(text.startsWith('Mismatch')?'DNA repair':'Gene regulation',[source(text)]).ungraded,true,text);
 }
});

test('unseen local concepts require complete supported relationships',()=>{
 for(const [topic,text,answer] of [
  ['Database indexing','A database index speeds up data retrieval.','Faster data retrieval'],
  ['Thermodynamics','Heat flows from a hotter body to a colder body.','From hotter to colder'],
  ['Software engineering','Unit tests check individual components of software.','Individual components']
 ]){
  const result=lesson(topic,[source('Introduction\n'+text,'Handout')]);
  assert.equal(result.quiz.choices[result.quiz.correct],answer);
  assert.equal(result.citation,'Handout · line 2 · '+text);
  assert.equal(lesson(topic,[source('A title alone provides no evidence.')]).ungraded,true);
 }
});

test('new concepts reject reversed, negated, and conflicting evidence',()=>{
 for(const [topic,positive,bad] of [
  ['Database indexing','A database index speeds up data retrieval.','A database index does not speed up data retrieval.'],
  ['Thermodynamics','Heat flows from a hotter body to a colder body.','Heat flows from a colder body to a hotter body.'],
  ['Software engineering','Unit tests check individual components of software.','Unit tests do not check individual components of software.']
 ]){
  assert.equal(lesson(topic,[source(bad)]).ungraded,true);
  for(const pair of [[positive,bad],[bad,positive]]) assert.equal(lesson(topic,pair.map(text=>source(text))).ungraded,true);
 }
});

test('equivalent source permutations select the same citation and preserve existing quizzes',()=>{
 const first=source('Mismatch repair corrects mispaired bases left after copying.','A');
 const second=source('Mispaired bases are corrected by mismatch repair after replication.','B');
 const a=lesson('DNA repair',[first,second]),b=lesson('DNA repair',[second,first]);
 assert.equal(a.citation,b.citation);
 assert.equal(a.quiz.question,'Which pathway corrects mispaired bases left after replication?');
 assert.deepEqual(a.quiz.choices,['Mismatch repair','Nucleotide excision repair','Homologous recombination','Non-homologous end joining']);
 assert.equal(lesson('Gene regulation',[source('A repressor bound to an operator can reduce transcription.')]).quiz.question,'What can happen when a repressor binds an operator?');
});

test('determiners, qualifications and adjacent retractions',()=>{
 const phrase='After DNA replication, mismatched bases are corrected by the mismatch repair pathway.';
 assert.equal(lesson('DNA repair',[source(phrase)]).quiz.choices[0],'Mismatch repair');
 for(const text of ['It is false that '+phrase,'Myth:\n'+phrase,phrase+' This is incorrect.',phrase.replace('.','?')]){
  assert.equal(lesson('DNA repair',[source(text)]).ungraded,true,text);
 }
});

test('an explicitly incorrect example cannot become graded lesson evidence',()=>{
 const claim='Unit tests check individual components of software.';
 assert.equal(lesson('Software engineering',[source('Incorrect statements:\n'+claim)]).ungraded,true);
 assert.equal(lesson('Software engineering',[source('Verified statements:\n'+claim)]).ungraded,undefined);
});
