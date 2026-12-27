import test from 'node:test';
import assert from 'node:assert/strict';
import { approvedSnapshot } from '../server/learner-sync.js';
import { relevantMemories } from '../src/learner-context.js';

const input = { revision:0, approved:true, profile:{semester:'VI', university:'Example University'},
 memories:[{kind:'difficulty',topic:'AVL deletion',value:'Needs guided balance checks'},
           {kind:'goal',topic:'History',value:'Check provenance'}] };
test('sync requires explicit approval and rejects account IDs, private files and duplicate facts', () => {
 assert.ok(approvedSnapshot(input));
 assert.equal(approvedSnapshot({...input, revision: 2147483648}), null);
 assert.equal(approvedSnapshot({...input,approved:false}),null);
 assert.equal(approvedSnapshot({...input,owner:'someone-else'}),null);
 assert.equal(approvedSnapshot({...input,profile:{name:'C:\\Users\\private.pdf'}}),null);
 assert.equal(approvedSnapshot({...input,memories:[input.memories[0],input.memories[0]]}),null);
});
test('task relevance separates topical and role-specific memories', () => {
 const snapshot = approvedSnapshot(input);
 assert.deepEqual(relevantMemories(snapshot,'revision','AVL tree deletion'),[input.memories[0]]);
 assert.deepEqual(relevantMemories(snapshot,'assessment','History essay'),[]);
 assert.deepEqual(relevantMemories(snapshot,'unknown','AVL'),[]);
});
