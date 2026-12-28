import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as evidence from '../src/retrieval.js';

const model=JSON.parse(readFileSync(new URL('../src/rank-model.json',import.meta.url)));
// Replay these cases with the old ranking before the support classifier exists.
const find=(query,materials)=>evidence.documentEvidence?.(query,materials) ??
  {status:'suggestions',hits:evidence.rank(query,materials,model)};
const document=(label,text)=>({label,text});

test('fewest hops retrieves the unweighted BFS passage and its explicit answer',()=>{
 const result=find('What finds the fewest hops between two nodes?',[
  document('Network reading','Nodes in this overlay gossip about disconnected peers.'),
  document('Graph handout','[Page 7]\nBreadth-first search finds shortest paths in an unweighted graph by exploring successive layers.'),
 ]);
 assert.equal(result.status,'related');
 assert.match(result.hits[0].label,/Graph handout · page 7/i);
 assert.equal(result.hits[0].text,'Breadth-first search finds shortest paths in an unweighted graph by exploring successive layers.');
});

test('AVL height material cannot substantiate the inventor’s birthday',()=>{
 const result=find('AVL tree inventor birthday',[
  document('Tree notes','The AVL tree has logarithmic height. Rotations keep subtree heights close.'),
 ]);
 assert.equal(result.status,'unsupported');
 assert.equal(result.hits.length,0);
});

test('opposing AVL balance rules are displayed side by side without a supported winner',()=>{
 const documents=[
  document('Draft notes','[Page 3]\nAn AVL tree permits a balance factor of 2 and remains balanced.'),
  document('Reviewed notes','[Page 9]\nAn AVL tree’s balance factor has at most 1 in absolute value.'),
  document('Worked solution','An AVL balance factor temporarily reaches 2 before rotation.'),
 ];
 const result=find('What balance factor is permitted in an AVL tree?',documents);
 assert.equal(result.status,'conflict');
 assert.equal(result.hits.length,2);
 assert.deepEqual(new Set(result.hits.map(row=>row.label.split(' · ')[0])),new Set(['Draft notes','Reviewed notes']));
 assert.equal(find('What balance factor is permitted in an AVL tree?',documents.slice(1)).status,'related');
});

test('a linear-time binary search distractor cannot override the logarithmic passage',()=>{
 const documents=[
  document('Unreviewed','Binary search time complexity on a sorted random-access array is O(n).'),
  document('Reference','[Page 4]\nStandard binary search halves the sorted search interval, giving O(log n) worst-case time.'),
 ];
 const query='What is the time complexity of standard binary search on a sorted random-access array?';
 const disputed=find(query,documents);
 assert.equal(disputed.status,'conflict');
 assert.ok(disputed.hits.some(row=>row.text.includes('O(log n)')));
 assert.equal(find(query,[documents[0]]).status,'related');
 const remaining=find(query,documents.slice(1));
 assert.equal(remaining.status,'related');
 assert.match(remaining.hits[0].label,/Reference · page 4/i);
 assert.equal(find(query,[]).hits.length,0);
});

test('word wraps preserve page attribution and a different algorithm does not contradict binary search',()=>{
 const query='What is the time complexity of binary search?';
 const result=find(query,[document('Comparisons',
  '[Page 1]\nLinear search is O(n).\n[Page 2]\nBinary search halves the interval, giving\nO(log n) time, whereas linear search takes O(n).')]);
 assert.equal(result.status,'related');
 assert.match(result.hits[0].label,/page 2/i);
 assert.match(result.hits[0].text,/giving\nO\(log n\)/);
 const doubtful=find(query,[document('Review','It is incorrect that binary search takes O(n).')]);
 assert.equal(doubtful.status,'related');
});


test('quantity and complexity comparisons work beyond the original probes',()=>{
 const limit=find('What is the permitted queue capacity?', [
  document('Policy A','The queue capacity is at most 10.'),
  document('Policy B','The queue capacity permits 20.'),
 ]);
 assert.equal(limit.status,'conflict');
 const unrelated=find('What is the permitted queue capacity?', [
  document('Queue','The queue capacity is at most 10.'),
  document('Tank','The tank capacity permits 20.'),
 ]);
 assert.notEqual(unrelated.status,'conflict');
 const sorting=find('What is merge sort time complexity?', [
  document('First','Merge sort takes O(n) time.'),
  document('Second','Merge sort takes O(log n) time.'),
 ]);
 assert.equal(sorting.status,'conflict');
});


test('repeated legal-size documents remain responsive and detect a late conflict',()=>{
 const repeated='The queue capacity is at most 10. '.repeat(1400);
 const start=performance.now();
 const result=find('What is the queue capacity?', [document('Queue',repeated+' The queue capacity permits 20.')]);
 assert.equal(result.status,'conflict');
 assert.ok(performance.now()-start<4000,'large repeated document should not freeze the UI');
});
