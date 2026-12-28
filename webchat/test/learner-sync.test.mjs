import test from 'node:test';
import assert from 'node:assert/strict';
import { approvedCheckpoints, approvedSnapshot, createLearnerStore } from '../server/learner-sync.js';
import { relevantMemories } from '../src/learner-context.js';
import { identifyPortableCheckpoints } from '../src/catalog-progress.js';

const input = { revision:0, approved:true, profile:{semester:'VI', university:'Example University'},
 memories:[{kind:'difficulty',topic:'AVL deletion',value:'Needs guided balance checks'},
           {kind:'goal',topic:'History',value:'Check provenance'}] };

test('checkpoint sync admits only explicitly approved built-in checkpoint identifiers', () => {
 const snapshot={courseId:'ds',revision:3,approved:true,completed:['1:0','0:1']};
 assert.deepEqual(approvedCheckpoints(snapshot),['0:1','1:0']);
 for(const invalid of [
   {...snapshot,courseId:'custom-learner-course'}, {...snapshot,approved:false},
   {...snapshot,completed:['0:1','0:1']}, {...snapshot,completed:['31:31']},
   {...snapshot,attachment:'private.pdf'}, {...snapshot,revision:-1},
 ]) assert.equal(approvedCheckpoints(invalid),null);
 assert.deepEqual(approvedCheckpoints({...snapshot,completed:[]}),[]);
});
test('portable course copies share only opaque completed checkpoint identifiers', () => {
 const original={id:'draft',modules:[{lessons:[{title:'Private topic'},{title:'Private outline',ungraded:true}]}]};
 const courseId=identifyPortableCheckpoints(original);
 const completed=[original.modules[0].lessons[0].checkpointSyncId];
 const imported=JSON.parse(JSON.stringify(original));
 imported.id='independent-import';
 imported.modules[0].lessons.push({title:'A newly generated module'});
 assert.equal(identifyPortableCheckpoints(imported),courseId);
 assert.equal(imported.modules[0].lessons[0].checkpointSyncId,completed[0]);
 assert.equal(imported.modules[0].lessons[1].checkpointSyncId,undefined);
 assert.notEqual(imported.modules[0].lessons[2].checkpointSyncId,completed[0]);
 const snapshot={courseId,revision:3,approved:true,completed};
 assert.deepEqual(approvedCheckpoints(snapshot),completed);
 assert.equal(approvedCheckpoints({...snapshot,completed:['Private topic']}),null);
 assert.equal(approvedCheckpoints({...snapshot,completed:['0:1']}),null);
 assert.equal(approvedCheckpoints({...snapshot,completed:[completed[0],completed[0]]}),null);
 assert.equal(approvedCheckpoints({...snapshot,source:'Private topic'}),null);
});
test('sync requires explicit approval and rejects account IDs, private files and duplicate facts', () => {
 assert.ok(approvedSnapshot(input));
 assert.equal(approvedSnapshot({...input, revision: 2147483648}), null);
 assert.equal(approvedSnapshot({...input,approved:false}),null);
 assert.equal(approvedSnapshot({...input,owner:'someone-else'}),null);
 assert.equal(approvedSnapshot({...input,profile:{name:'C:\\Users\\private.pdf'}}),null);
 assert.equal(approvedSnapshot({...input,memories:[input.memories[0],input.memories[0]]}),null);
});
test('sync rejects unpaired surrogates while accepting valid supplementary characters', () => {
 for (const malformed of ['\ud800', '\udc00', 'a\ud800b']) {
   assert.equal(approvedSnapshot({...input, profile:{name:malformed}}), null);
   assert.equal(approvedSnapshot({...input, memories:[{...input.memories[0], topic:malformed}]}), null);
   assert.equal(approvedSnapshot({...input, memories:[{...input.memories[0], value:malformed}]}), null);
 }
 assert.ok(approvedSnapshot({...input, profile:{name:'Learner 😀'},
   memories:[{...input.memories[0], topic:'Trees 🌳', value:'Practised 😀'}]}));
});
test('task relevance separates topical and role-specific memories', () => {
 const snapshot = approvedSnapshot(input);
 assert.deepEqual(relevantMemories(snapshot,'revision','AVL tree deletion'),[input.memories[0]]);
 assert.deepEqual(relevantMemories(snapshot,'assessment','History essay'),[]);
 assert.deepEqual(relevantMemories(snapshot,'unknown','AVL'),[]);
});

test('learner-approved scopes preserve legacy records and reject forged metadata', () => {
 const limited = {...input.memories[0], roles:['planner'], source:'conversation'};
 const snapshot = approvedSnapshot({...input, memories:[limited]});
 assert.deepEqual(snapshot.memories, [limited]);
 assert.deepEqual(relevantMemories(snapshot, 'tutor', 'AVL deletion'), []);
 assert.deepEqual(relevantMemories(snapshot, 'planner', 'AVL deletion'), [limited]);
 for (const invalid of [{roles:['admin']},{roles:['planner','planner']},{source:'external transcript'}, {owner:'other'}]) {
   assert.equal(approvedSnapshot({...input, memories:[{...limited,...invalid}]}), null);
 }
 assert.deepEqual(relevantMemories(approvedSnapshot({...input,memories:[{...limited,roles:[]}]}),
   'planner','AVL deletion'), []);
});

test('correcting an approved fact keeps its revoked recipients revoked', async () => {
 const {applyReviewedMemories} = await import('../src/memory-candidates.js');
 const previous = [
   {...input.memories[0], roles:['tutor','planner']},
   {...input.memories[0], kind:'prior-knowledge', roles:['tutor']},
 ];
 const next = applyReviewedMemories(previous, [
   {kind:'prior-knowledge', topic:'AVL node removal', value:'Practised successfully', source:'conversation'},
 ]);
 assert.equal(next.length, 1);
 assert.deepEqual(next[0].roles, ['tutor']);
 assert.deepEqual(relevantMemories({memories:next}, 'planner', 'AVL deletion'), []);
});

test('correcting study availability preserves its existing recipient restrictions', async () => {
 const {applyReviewedMemories} = await import('../src/memory-candidates.js');
 const previous = {kind:'study-preference', topic:'Study availability', value:'20 minutes every day', roles:['planner']};
 const updated = {kind:'study-preference', topic:'Study availability', value:'45 minutes every evening', source:'conversation'};
 assert.deepEqual(applyReviewedMemories([previous],[updated]), [{...updated,roles:['planner']}]);
});

test('availability with an excluded day is not silently generalized', async () => {
 const {suggestStudyMemories} = await import('../src/memory-candidates.js');
 assert.equal(suggestStudyMemories('I have 45 minutes every evening except Wednesday.').length, 0);
});

test('production sync uses its identity branch and rejects a different compute', async () => {
 const env = {
   STUDYPILOT_LEARNER_SYNC: '1',
   VERCEL_ENV: 'production',
   NEON_AUTH_URL: 'https://ep-production.neonauth.example.neon.tech/neondb/auth',
   NEON_DATABASE_URL: 'postgresql://fixture@ep-production-pooler.example.neon.tech/neondb',
   STUDYPILOT_QUOTA_SUBJECT_KEY: 'synthetic testing key of at least 32 characters',
 };
 let calls = 0;
 const connect = url => {
   assert.equal(url, env.NEON_DATABASE_URL);
   return {query: async (query, args) => {
     calls++;
     assert.match(query, /where owner = \$1/);
     assert.match(args[0], /^[a-f0-9]{64}$/);
     return [];
   }};
 };
 const chosen = createLearnerStore(env, connect);
 assert.deepEqual(await chosen('production-user', {operation:'read'}), {
   status:200, record:{revision:0, profile:{}, memories:[]}
 });
 const mismatch = createLearnerStore({
   ...env, NEON_DATABASE_URL: env.NEON_DATABASE_URL.replace('ep-production', 'ep-development')
 }, connect);
 assert.equal((await mismatch('production-user', {operation:'read'})).status, 503);
 const disabled = createLearnerStore({...env, STUDYPILOT_LEARNER_SYNC:'0'}, connect);
 assert.equal((await disabled('production-user', {operation:'read'})).status, 503);
 assert.equal(calls, 1);
});

test('preview sync requires an explicit production compute exclusion and a matching isolated branch', async () => {
 const env = {
   STUDYPILOT_LEARNER_SYNC: '1',
   VERCEL_ENV: 'preview',
   NEON_AUTH_URL: 'https://ep-preview.neonauth.example.neon.tech/neondb/auth',
   NEON_DATABASE_URL: 'postgresql://fixture@ep-preview-pooler.example.neon.tech/neondb',
   STUDYPILOT_QUOTA_SUBJECT_KEY: 'synthetic testing key of at least 32 characters',
 };
 const neverConnect = () => assert.fail('Invalid Preview configuration must not connect');
 for (const override of [
   {},
   {STUDYPILOT_PREVIEW_PRODUCTION_COMPUTE: 'ep-preview'},
   {STUDYPILOT_PREVIEW_PRODUCTION_COMPUTE: 'ep-production', NEON_DATABASE_URL: env.NEON_DATABASE_URL.replace('ep-preview', 'ep-production')},
 ]) {
   const read = createLearnerStore({...env, ...override}, neverConnect);
   assert.equal((await read('preview-user', {operation:'read'})).status, 503);
 }
 const read = createLearnerStore({...env, STUDYPILOT_PREVIEW_PRODUCTION_COMPUTE: 'ep-production'},
   () => ({query: async () => []}));
 assert.equal((await read('preview-user', {operation:'read'})).status, 200);
});
