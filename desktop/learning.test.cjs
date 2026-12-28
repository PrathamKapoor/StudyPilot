'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { Profiles } = require('./profiles.cjs');
const { buildDraft, cleanCourse, studyPlan } = require('./learning.cjs');
const { hostedReply, reviewedText } = require('./conversation.cjs');
const pilotTime = Date.parse('2026-12-25T10:00:00Z');

test('drafts contain substantive lessons, stable prerequisite order and bounded days', () => {
  for (const topic of ['AVL trees', 'Introductory thermodynamics']) {
    const draft = cleanCourse(buildDraft({ topic, minutes: 20, level: 'Starting out' }));
    const lessons = draft.modules.flatMap(module => module.lessons);
    assert.ok(lessons.length >= 3);
    assert.ok(lessons.every(lesson => lesson.body.length > 200 && lesson.quiz && lesson.sources.length));
    assert.ok(studyPlan(draft, {}).every(day => day.minutes <= 20));
    const broken = structuredClone(draft);
    broken.modules[0].lessons[0].requires = [lessons[1].id];
    assert.throws(() => cleanCourse(broken), /prerequisite/i);
  }
});

test('a single-lesson pack opens offline with authored practice and a graded checkpoint', () => {
  for (const topic of ['Operating Systems', 'Software Engineering', 'Research Methodology',
    'Human-Computer Interaction', 'Economics', 'Marine Ecology', 'Linguistics', 'Cartography']) {
    const draft = cleanCourse(buildDraft({ topic, minutes: 20 }));
    assert.equal(draft.modules.length, 1, topic);
    const [lesson] = draft.modules[0].lessons;
    assert.ok(lesson.practice?.independent && lesson.practice?.mastery, topic);
    assert.ok(lesson.body.length > 200 && lesson.quiz && lesson.sources.length, topic);
  }
});

test('the reviewed DSA draft teaches both requested balanced tree families', () => {
  const {interpretStudyRequest, starterTopics} = require('../webchat/src/study-intent.js');
  const {topic} = interpretStudyRequest('plan a course for me to lean DSA especially AV;L and RB treees');
  const draft = buildDraft({topic, syllabus:starterTopics(topic), minutes:25});
  const lessons = draft.modules.flatMap(module=>module.lessons);
  assert.equal(lessons[0].title,'Binary search trees');
  assert.ok(lessons.some(lesson=>lesson.title==='AVL deletion and rebalancing'));
  assert.ok(lessons.some(lesson=>lesson.title==='Red-Black deletion'&&lesson.sources.includes('redBlack')));
  assert.ok(lessons.every(lesson=>lesson.quiz));
});

test('syllabus draft preserves learner text and does not invent an assessment', () => {
  const draft = buildDraft({ topic: 'Ocean currents', syllabus: 'Surface currents\nDeep circulation' });
  assert.deepEqual(draft.modules[0].lessons.map(lesson => lesson.title), ['Surface currents', 'Deep circulation']);
  assert.ok(draft.modules[0].lessons.every(lesson => lesson.quiz === null && lesson.sources.length === 0));
  const sections = buildDraft({ topic: 'Ocean currents', syllabus: '# Surface currents\nWind transfers momentum to water.\n## Deep circulation\nDensity differences matter.' });
  assert.equal(sections.modules[0].lessons[0].body, 'Wind transfers momentum to water.');
  assert.equal(sections.modules[0].lessons[1].title, 'Deep circulation');
});

test('profiles isolate course data, require passphrases and restore after restart', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'studypilot-profiles-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  let profiles = new Profiles(root);
  const alice = await profiles.create('Alice', 'Alice study phrase');
  const bob = await profiles.create('Bob', 'Bob study phrase');
  await profiles.write(alice.id, { ...alice.state, theme: 'dark' });
  profiles = new Profiles(root);
  await assert.rejects(profiles.unlock(alice.id, 'Bob study phrase'), /incorrect/i);
  assert.equal((await profiles.unlock(alice.id, 'Alice study phrase')).theme, 'dark');
  assert.equal((await profiles.unlock(bob.id, 'Bob study phrase')).theme, 'system');
  const primary = path.join(root, alice.id, 'learning.json');
  const raw = await fs.readFile(primary, 'utf8');
  assert.equal(JSON.parse(raw).envelope, 2);
  assert.doesNotMatch(raw, /dark|courses|Alice study phrase/);
  profiles.lock(alice.id);
  await assert.rejects(profiles.write(alice.id, alice.state), /unlock/i);
  await fs.writeFile(primary, '{"invalid":');
  assert.equal((await profiles.unlock(alice.id, 'Alice study phrase')).theme, 'dark');
});

test('hosted message includes only the reviewed excerpt and bounded recent turns', () => {
  const thread = { turns: ['old turn', 'one', 'two', 'three', 'four'].map(text => ({ role: 'user', text })) };
  const result = reviewedText('Why?', thread, { title: 'Systems', body: 'A system has a boundary.', progress: 'private-progress' }, 'Study paragraph.');
  assert.match(result, /Learner: one/);
  assert.match(result, /Study paragraph/);
  assert.doesNotMatch(result, /old turn|private-progress/);
  assert.throws(() => reviewedText('Do not send nvapi-' + 'A'.repeat(30), thread, null, ''), /credential/i);
});

test('streamed hosted reply handles chunk boundaries and requires a complete response', async () => {
  const signal = new AbortController().signal;
  const encode = new TextEncoder();
  const parts = ['data: {"event":"text","text":"Hello', '"}\n\ndata: {"event":"text","text":" again."}\n', '\ndata: {"event":"done"}\n\n'];
  const makeStream = values => new Response(new ReadableStream({
    start(controller) { for (const value of values) controller.enqueue(encode.encode(value)); controller.close(); },
  }), { headers: { 'content-type': 'text/event-stream; charset=utf-8' } });
  const events = [];
  assert.equal(await hostedReply('Public topic question', { signal, now: pilotTime, onText: text => events.push(text),
    request: async (target, options) => {
      assert.equal(target, 'https://ask-pip.vercel.app/api/chat');
      assert.equal(options.redirect, 'error');
      assert.equal(JSON.parse(options.body).source, 'demo');
      return makeStream(parts);
    } }), 'Hello again.');
  assert.deepEqual(events, ['Hello', ' again.']);
  await assert.rejects(hostedReply('Public topic question', { signal, now: pilotTime, onText() {}, request: async () => makeStream(parts.slice(0, 2)) }), /complete reply/);
});

test('quota exhaustion, network loss and cancellation never reroute to another provider', async () => {
  const controller = new AbortController();
  let requests = 0;
  const ask = request => hostedReply('Public topic question', { signal: controller.signal, now: pilotTime, onText() {}, request: (...args) => {
    requests++; return request(...args);
  } });
  await assert.rejects(ask(async () => new Response(null, { status: 429 })), /shared limit/);
  await assert.rejects(ask(async () => { throw Error('offline'); }), /could not connect/);
  controller.abort();
  await assert.rejects(ask(async (_, options) => { options.signal.throwIfAborted(); }), /stopped/);
  assert.equal(requests, 3);
  await assert.rejects(hostedReply('Public topic question', { signal: controller.signal, now: Date.parse('2027-01-01'), onText() {},
    request: async () => { throw Error('Network should not be used'); } }), /ended/);
});

test('native planning preserves the authored library and all thirteen outline units', () => {
  for (const topic of ['Python', 'Python programming', 'DBMS']) {
    const rows = buildDraft({topic, syllabus:'Unmatched unit'}).modules.flatMap(m=>m.lessons);
    assert.equal(rows[0].quiz,null);
    assert.ok(rows.slice(1).every(l=>l.quiz));
    assert.ok(rows.length>2);
  }
  const syllabus=Array.from({length:13},(_,i)=>'Topic '+i).join('\n');
  assert.equal(buildDraft({topic:'C',syllabus}).modules[0].lessons.length,13);
  assert.throws(()=>buildDraft({topic:'C',deadline:'2001-01-01'}));
});

test('an unnumbered geology glossary retains page evidence in native assessments',()=>{
 const syllabus = `[Page 8]
Laccolith denotes a dome shaped intrusion of igneous rock.
Batholith denotes a large body of intrusive igneous rock.
Sill denotes a sheet intrusion parallel to surrounding layers.
Dike denotes an intrusion cutting across existing rock layers.`;
 const course=cleanCourse(buildDraft({topic:'Igneous geology',minutes:20,level:'Starting out',syllabus,syllabusName:'Field notes'}));
 const lessons=course.modules.flatMap(m=>m.lessons);
 assert.equal(lessons.length,4);
 for(const l of lessons){
  assert.equal(l.quiz.choices[l.quiz.correct],l.title);
  assert.match(l.locator,/Field notes · page 8/);
 }
});
