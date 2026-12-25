import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {rank,features,score} from '../src/retrieval.js';
const model=JSON.parse(fs.readFileSync(new URL('../src/rank-model.json',import.meta.url)));
const cases=JSON.parse(fs.readFileSync(new URL('../research/retrieval-cases.json',import.meta.url)));
test('held-out original passages are ranked against distractors',()=>{
 for(const [q,p,n] of cases.heldout){assert.ok(score(features(q,p),model)>score(features(q,n),model),q);const results=rank(q,[{label:'correct',text:p},{label:'distractor',text:n}],model);assert.equal(results[0]?.index,0,q)}
});
test('irrelevant sources return no evidence; ranking retains exact quotes',()=>{assert.equal(rank('photosynthesis',[{label:'SQL',text:'SQL joins combine rows from relational databases.'}],model).length,0);const original='An AVL tree maintains its balance using rotations.';assert.equal(rank('AVL tree rotations',[{label:'note',text:original}],model)[0].text,original)});
