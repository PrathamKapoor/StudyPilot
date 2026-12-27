import test from 'node:test';
import assert from 'node:assert/strict';
import {grounded,makeCourseDraft} from '../src/planning.js';
const sets=[
 [['Moraine','a deposit of rock debris carried by moving ice'],['Drumlin','an elongated hill formed beneath a moving glacier'],['Esker','a winding ridge deposited by subglacial meltwater'],['Cirque','a basin eroded at the head of a glacier']],
 [['Anaphora','repetition of a phrase at the beginning of successive clauses'],['Chiasmus','a reversal of the structure in parallel phrases'],['Litotes','understatement expressed through negation of the opposite'],['Metonymy','substitution of an associated name for a thing']],
 [['Xylem','vascular tissue carrying water through a plant'],['Phloem','living tissue transporting sugars through a plant'],['Cambium','a layer producing new vascular tissue'],['Stoma','a pore regulating the exchange of gases']]
];
function notes(rows){return {label:'seminar.txt',text:'[Page 7]\n'+rows.map(([term,meaning])=>term+' is defined as '+meaning+'.').join('\n')}}
test('extractive checks retain exact citations and stable keys across orderings',()=>{
 for(const rows of sets)for(const [term,definition] of rows){
  for(const source of [notes(rows),notes([...rows].reverse())]){
   const l=grounded(term,[source]);assert.ok(l,term);
   assert.equal(l.quiz.choices[l.quiz.correct],term);
   assert.equal(new Set(l.quiz.choices).size,4);
   assert.ok(l.quiz.question.includes(definition));
   assert.equal(source.text.slice(l.span.start,l.span.end),term+' is defined as '+definition+'.');
   assert.match(l.citation,/page 7/);
  }
 }
});
test('inadequate, contradicted or equivocal notes abstain',()=>{
 for(const rows of sets){
  const [term,meaning]=rows[0],src=notes(rows);
  for(const sources of [[notes(rows.slice(0,3))],[src,notes([[term,'a very different and conflicting concept']])],
    [src,notes([['Synonym',meaning]])],[{...src,text:src.text.replace('is defined as','is not defined as')}],
    [{...src,text:src.text.replace(term,'It is a myth that '+term)}],
    [src,{label:'erratum',text:term+' is not '+meaning+'.'}]]){
   assert.equal(grounded(term,sources),undefined,term);
  }
 }
});

test('a glossary produces assessable modules unless a learner specifies an outline',()=>{
 for(const rows of sets){
  const request={topic:'Seminar',level:'Starting out',sources:[notes(rows)]};
  const draft=makeCourseDraft(request);
  assert.deepEqual(draft.course.modules.map(m=>m.title),rows.map(r=>r[0]));
  for(const m of draft.course.modules)assert.ok(m.lessons[0].quiz);
  assert.equal(makeCourseDraft({...request,syllabus:rows[0][0]}).course.modules.length,1);
 }
});

test('a retraction following a definition and a list of false claims cannot become answer keys',()=>{
 const rows=[...sets[0],...sets[1]];
 const src=notes(rows);
 const retracted=src.text.replace('ice.', 'ice.\nThe previous statement is incorrect.');
 assert.equal(grounded('Moraine',[{...src,text:retracted}]),undefined);
 assert.equal(grounded('Esker',[{...src,text:'Incorrect claims:\n'+src.text.split('\n').slice(1).join('\n')}]),undefined);
 const single=notes(rows.slice(0,1));
 assert.equal(grounded('Moraine',[single,src]).quiz.choices.length,4);
});
