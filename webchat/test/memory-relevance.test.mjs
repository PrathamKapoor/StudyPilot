import test from 'node:test';
import assert from 'node:assert/strict';
import { academicMemoryPacket, relevantMemories } from '../src/learner-context.js';
import { semanticAcademicCandidates } from '../src/academic-memory.js';

const memory = (topic, fields = {}) => ({kind:'difficulty', topic, value:'Practise independently', ...fields});
const names = rows => rows.map(row => row.topic);
const topics = ['AVL deletion', 'DNA deletion', 'SQL deletion', 'Binary trees', 'Decision trees', 'AVL rotations'];
const rows = topics.map(topic => memory(topic));
const retrieve = (topic, memories = rows, options) => names(relevantMemories({memories}, 'planner', topic, options));

test('the reported overlap and DSA cases use academic relationships', () => {
  assert.deepEqual(retrieve('AVL deletion'), ['AVL deletion']);
  assert.deepEqual(new Set(retrieve('Data Structures and Algorithms especially AVL and Red-Black trees')),
    new Set(['AVL deletion','AVL rotations','Binary trees']));
  assert.deepEqual(new Set(retrieve('DSA')), new Set(['AVL deletion','AVL rotations','Binary trees']));
  assert.deepEqual(retrieve('deletion'), []);
  assert.deepEqual(retrieve('trees'), []);
});
test('aliases preserve specific subjects and negation', () => {
  assert.deepEqual(retrieve('AVL node removal'), ['AVL deletion']);
  assert.deepEqual(retrieve('DSA but skip AVL'), ['Binary trees']);
  assert.deepEqual(retrieve('red-black tree deletion, not AVL deletion'), []);
  assert.deepEqual(retrieve('linear regression', [memory('linear regression'),memory('linear algebra'),memory('logistic regression')]),
    ['linear regression']);
  assert.deepEqual(retrieve('geological fault slip', [memory('geological fault slip'),memory('electrical fault diagnosis')]),
    ['geological fault slip']);
});
test('access, expiry, and supersession are applied before matching', () => {
  const now = Date.parse('2027-03-01');
  const data = [
    memory('AVL deletion', {owner:'other'}),
    memory('AVL deletion', {roles:['tutor']}),
    memory('AVL deletion', {expiresAt:'2027-02-05'}),
    memory('AVL deletion', {revoked:true}),
    memory('AVL rotations', {owner:'active', scope:'course', scopeId:'course-2'}),
    memory('AVL deletion', {updatedAt:'2027-01-01'}),
    memory('AVL deletion', {kind:'prior-knowledge', updatedAt:'2027-02-01'}),
  ];
  const options = {now, owner:'active', courseId:'course-1'};
  const selected = relevantMemories({memories:data}, 'planner', 'AVL', options);
  assert.deepEqual(selected, [data.at(-1)]);
  assert.deepEqual(retrieve('AVL', data.slice(0,5), options), []);
});
test('ranking is reproducible and prefers a more recent and confident related difficulty', () => {
  const data = [
    memory('AVL deletion', {updatedAt:'2027-01-01',confidence:.5}),
    memory('AVL rotations', {updatedAt:'2027-01-20',confidence:.95}),
  ];
  const options = {now:Date.parse('2027-02-01')};
  assert.deepEqual(retrieve('AVL',data,options), ['AVL rotations','AVL deletion']);
  assert.deepEqual(retrieve('AVL',[...data].reverse(),options), retrieve('AVL',data,options));
});

test('a scoped packet excludes private profile fields and is bounded', () => {
  const packet = academicMemoryPacket({
    profile:{name:'Private name',university:'Private institution',dailyMinutes:'30'},
    memories:[memory('AVL deletion'),memory('DNA deletion')],
  }, 'planner', 'AVL deletion');
  assert.equal(packet.version,1);
  assert.deepEqual(packet.memories.map(row => row.topic),['AVL deletion']);
  assert.deepEqual(packet.preferences,{dailyMinutes:30});
  assert.doesNotMatch(JSON.stringify(packet),/Private|DNA/);
  assert.deepEqual(academicMemoryPacket({profile:{dailyMinutes:'30'},memories:[]},'discovery','AVL').preferences,{});
});

test('explicit learner statements produce review candidates without accepting quotes or temporary instructions', async () => {
  const { suggestStudyMemories } = await import('../src/memory-candidates.js');
  assert.deepEqual(suggestStudyMemories('I already know BSTs but struggle with AVL deletion.').map(({kind,topic}) => [kind,topic]),
    [['prior-knowledge','BSTs'],['difficulty','AVL deletion']]);
  assert.deepEqual(suggestStudyMemories('I already understand AVL deletion now.').map(({kind,topic}) => [kind,topic]),
    [['prior-knowledge','AVL deletion']]);
  for (const text of ['Alice says "I struggle with AVL deletion."', '> I struggle with AVL deletion', 'Explain in Hindi just for today.']) {
    assert.deepEqual(suggestStudyMemories(text),[]);
  }
});

test('a revocation or expired replacement cannot disclose a stale version of the same record', () => {
  const initial = memory('AVL deletion', {id:'memory-1',revision:1,owner:'a'});
  const options = {owner:'a',now:Date.parse('2027-05-01')};
  for (const metadata of [{revoked:true}, {expiresAt:'2027-04-01'}, {roles:['tutor']}]) {
    assert.deepEqual(retrieve('AVL',[initial,{...initial,revision:2,...metadata}],options),[]);
  }
  assert.deepEqual(retrieve('AVL',[initial,{...initial,revision:2,owner:'b',revoked:true}],options),['AVL deletion']);
});

test('draft edits preview a single scoped change and leave the original intact', async () => {
  const { proposeOutlineEdit } = await import('../src/outline-edits.js');
  const draft = { syllabus:'BST fundamentals\nAVL rotations\nRed-Black deletion',minutes:35 };
  const skip = proposeOutlineEdit('Skip BST fundamentals.',draft);
  assert.deepEqual(skip.changes,['Remove BST fundamentals','Check prerequisite coverage before approving.']);
  assert.equal(skip.patch.syllabus,'AVL rotations\nRed-Black deletion');
  assert.equal(proposeOutlineEdit('I only have 20 minutes per day.',draft).patch.minutes,20);
  assert.equal(proposeOutlineEdit('Skip deletion.',{...draft,syllabus:'AVL deletion\nRed-Black deletion'}),null);
  assert.equal(draft.minutes,35);
  assert.match(draft.syllabus,/BST fundamentals/);
});

test('unclassified paraphrases need several distinctive anchors', () => {
  const memories = [memory('Kinetic friction coefficients'),memory('Static friction thresholds'),memory('Friction in payroll')];
  assert.deepEqual(retrieve('How do coefficients of kinetic friction vary?',memories),['Kinetic friction coefficients']);
  assert.deepEqual(retrieve('How does friction work?',memories),[]);
});

test('an exclusion applies only to its clause and supports a specific excluded operation', () => {
  const topics = [memory('AVL deletion'),memory('AVL rotations'),memory('Binary trees'),memory('Genetics'),memory('Calculus')];
  assert.deepEqual(new Set(retrieve('BSTs, not AVL, and genetics',topics)),new Set(['Binary trees','Genetics']));
  assert.deepEqual(retrieve('AVL without deletion',topics), ['AVL rotations','Binary trees']);
  assert.deepEqual(retrieve('Calculus',topics),['Calculus']);
});

test('a reordered exclusion overrides a positive match in a composed study objective', () => {
  const memories = [memory('Kinetic friction coefficients'), memory('Static friction coefficients')];
  const objective = 'Kinetic friction coefficients and static friction coefficients, except coefficients of kinetic friction';
  assert.deepEqual(names(academicMemoryPacket({memories}, 'planner', objective).memories),
    ['Static friction coefficients']);
});

test('an unfamiliar exclusion filters semantic candidates before scoring', () => {
  const memories = [memory('Kinetic friction coefficients'), memory('Kinetic friction thresholds'),
    memory('Static friction coefficients')];
  const objective = 'Kinetic friction thresholds and static friction coefficients without the coefficient of kinetic friction';
  const semanticScores = new Map([['Kinetic friction coefficients', .99]]);
  assert.deepEqual(names(semanticAcademicCandidates({memories}, 'planner', objective)),
    ['Kinetic friction thresholds', 'Static friction coefficients']);
  assert.deepEqual(retrieve(objective, memories, {semanticScores}),
    ['Kinetic friction thresholds', 'Static friction coefficients']);
});

test('a delayed review proposal cannot commit a newly elapsed block', async () => {
  const { addsElapsedBlock } = await import('../src/calendar-view.js');
  const old = {id:'already-done',date:'2027-03-01',start:510,end:525};
  const added = {id:'review',date:'2027-03-01',start:540,end:555};
  const future = {id:'review',date:'2027-03-01',start:600,end:615};
  const now = new Date(2027,2,1,9,30);
  assert.equal(addsElapsedBlock([old,added],[old],now),true);
  assert.equal(addsElapsedBlock([old,future],[old],now),false);
});

test('study memory matches tutoring language and keeps parallel concept operations separate', () => {
  const memorySet=[...rows,memory('Red-Black insertion'),memory('Red-Black rotations')];
  assert.deepEqual(retrieve('Help me with AVL deletion before my exam.',memorySet),['AVL deletion']);
  assert.deepEqual(retrieve('How do I remove a node from an AVL tree?',memorySet),['AVL deletion']);
  assert.deepEqual(new Set(retrieve('AVL deletion and Red-Black insertion.',memorySet)),new Set(['AVL deletion','Red-Black insertion']));
});

test('the embedding input is restricted before semantic scoring', () => {
  const source = { owner:'learner-a', roles:['planner'] };
  const input = {memories:[
    memory('AVL rotations', source),
    memory('DNA deletion', source),
    memory('AVL foreign', {...source, owner:'learner-b'}),
    memory('AVL unrestricted by caller', {...source, roles:['tutor']}),
    memory('AVL expired', {...source, expiresAt:'2020-01-01'}),
    memory('AVL deleted', {...source, id:'one', revision:1}),
    memory('AVL deleted', {...source, id:'one', revision:2, revoked:true}),
    memory('AVL unapproved', {...source, approved:false}),
  ]};
  assert.deepEqual(names(semanticAcademicCandidates(input, 'planner',
    'AVL insertion and deletion, without rotations', {owner:'learner-a'})), []);
});

test('exam timing and multiple exclusions retain their individual subjects', () => {
  const memories = ['AVL deletion','AVL insertion','Red-Black insertion','Binary trees'].map(topic => memory(topic));
  assert.deepEqual(retrieve("AVL deletion for tomorrow's exam", memories), ['AVL deletion']);
  assert.deepEqual(retrieve('Help me remove a key from an AVL tree', memories), ['AVL deletion']);
  assert.deepEqual(new Set(retrieve('AVL deletion and insertion', memories)), new Set(['AVL deletion','AVL insertion']));
  const remaining = retrieve('DSA except AVL deletion and Red-Black insertion', memories);
  assert.ok(!remaining.includes('AVL deletion'));
  assert.ok(!remaining.includes('Red-Black insertion'));
});

test('a learner can review separate strengths and weaknesses from a longer introduction', async () => {
  const {suggestStudyMemories} = await import('../src/memory-candidates.js');
  const request = 'I am a third-year IT student. I have 45 minutes every evening. I understand BSTs but struggle with AVL deletion and Red-Black rotations.';
  assert.deepEqual(suggestStudyMemories(request).map(({kind, topic}) => [kind, topic]), [
    ['prior-knowledge', 'BSTs'], ['difficulty', 'AVL deletion'], ['difficulty', 'Red-Black rotations'],
    ['study-preference', 'Study availability'],
  ]);
});

test('an approved availability memory sets planning time only for an authorized planner', () => {
  const item = {kind:'study-preference', topic:'Study availability', value:'45 minutes every evening', roles:['planner']};
  assert.equal(academicMemoryPacket({profile:{},memories:[item]}, 'planner', 'Marine ecology').preferences.dailyMinutes, 45);
  assert.equal(academicMemoryPacket({profile:{dailyMinutes:'20'},memories:[item]}, 'planner', 'Marine ecology').preferences.dailyMinutes, 20);
  assert.equal(academicMemoryPacket({profile:{},memories:[{...item,roles:['tutor']}]}, 'planner', 'Marine ecology').preferences.dailyMinutes, undefined);
});

test('a shared excluded subject applies to multiple operations without affecting other subjects', () => {
  const memories = ['AVL deletion','AVL insertion','Red-Black insertion','Binary trees'].map(topic => memory(topic));
  const result = retrieve('DSA except AVL deletion and insertion', memories);
  assert.ok(!result.includes('AVL deletion'));
  assert.ok(!result.includes('AVL insertion'));
  assert.ok(result.includes('Red-Black insertion'));
});

test('comma-separated exclusions are not reintroduced as positive topics', () => {
  const memories = ['AVL deletion','AVL insertion','Red-Black insertion'].map(topic => memory(topic));
  const result = retrieve('DSA except AVL deletion, AVL insertion', memories);
  assert.ok(!result.includes('AVL deletion'));
  assert.ok(!result.includes('AVL insertion'));
  assert.ok(result.includes('Red-Black insertion'));
});

test('the final item in a comma-separated exclusion list remains excluded', () => {
  const memories = ['AVL deletion','AVL insertion','Red-Black insertion'].map(topic => memory(topic));
  assert.deepEqual(retrieve('DSA except AVL deletion, AVL insertion, and Red-Black insertion', memories), []);
});

test('a two-item except list keeps its final item excluded', () => {
  const memories = ['AVL deletion','AVL insertion'].map(topic => memory(topic));
  assert.deepEqual(retrieve('DSA except AVL deletion, and AVL insertion', memories), []);
});

test('prerequisite knowledge generalizes to a specific dependent topic', () => {
  const prerequisite = {kind:'prior-knowledge',topic:'Binary trees',value:'Already understand',roles:['planner']};
  const unrelated = {kind:'prior-knowledge',topic:'Genetics',value:'Already understand',roles:['planner']};
  assert.deepEqual(retrieve('AVL deletion',[prerequisite,unrelated]), ['Binary trees']);
});

test('a scoped preference correction overrides the long-term value in its active context', () => {
  const memories = [
    {kind:'study-preference',topic:'Study availability',value:'30 minutes every day',roles:['planner']},
    {kind:'study-preference',topic:'Study availability',value:'45 minutes every evening',roles:['planner'],scope:'course',scopeId:'course-1'},
  ];
  const packet = academicMemoryPacket({profile:{},memories},'planner','AVL',{courseId:'course-1'});
  assert.deepEqual(packet.preferences,{dailyMinutes:45});
});

test('an explicit example preference can be reviewed, corrected and restricted', async () => {
 const {suggestStudyMemories,applyReviewedMemories}=await import('../src/memory-candidates.js');
 const candidate=suggestStudyMemories('I prefer worked examples over theoretical explanations.')[0];
 assert.deepEqual(candidate,{kind:'study-preference',topic:'Explanation style',value:'Worked examples'});
 assert.deepEqual(suggestStudyMemories('I do not prefer worked examples.'),[]);
 const corrected=applyReviewedMemories([{...candidate,value:'Theory first',roles:['planner']}],[candidate]);
 assert.deepEqual(retrieve('Explanation style',corrected),['Explanation style']);
 assert.deepEqual(relevantMemories({memories:corrected},'tutor','Explanation style'),[]);
});
