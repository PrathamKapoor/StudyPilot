'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const vm = require('node:vm');
const { Profiles } = require('./profiles.cjs');
const { approveModule } = require('./curriculum-approval.cjs');
const { registerStudent } = require('./student.cjs');

test('reopened course reviews the exact original public URLs for the next module without local context', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'resume-course-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const profiles = new Profiles(root);
  const profile = await profiles.create('Learner', 'temporary passphrase');
  const listed = (id, requires) => ({ id, title: id, objective: 'Explain energy.', requires,
    lessons: [{ id: id + '-lesson', minutes: 20, title: 'Energy', objective: 'Describe energy.' }] });
  const outline = { title: 'Thermodynamics', modules: [listed('m1', []), listed('m2', ['m1'])] };
  const excerpt = 'Energy crosses the boundary when work is done on the system.';
  const source = { id: 's-1234567890abcd', url: 'https://openstax.org/reference', title: 'Energy', publisher: 'OpenStax',
    locator: 'Energy transfer', excerpt, accessedAt: '2026-12-25T12:00:00Z', usage: 'Reference', type: 'html', availability: 'retrieved' };
  const reviewedUrls = ['https://openstax.org/reference#chapter', 'https://www.mit.edu/other'];
  const module = { moduleId: 'm1', lessons: [{ id: 'm1-lesson', body: excerpt,
    example: { text: 'Compressing gas transfers energy.' }, assessment: { question: 'Does work transfer energy?', choices: ['Yes', 'No'], correct: 0,
      explanation: 'Work transfers energy.' }, citations: [{ sourceId: source.id, quote: excerpt }] }] };
  const course = approveModule({ approve: true, outline, module, sources: [source], reviewedSourceUrls: reviewedUrls, minutes: 20, topic: 'Energy', level: 'beginner' });
  course.materials = [{ name: 'private.txt', text: 'private local notes' }];
  course.progress[course.activeLesson] = { note: 'private progress note' };
  profile.state.courses.push(course); profile.state.activeCourse = course.id;
  await profiles.write(profile.id, profile.state); profiles.lock(profile.id);
  const restored = await profiles.unlock(profile.id, 'temporary passphrase');
  const reopened = restored.courses[0];
  const sourceText = await fs.readFile(path.join(__dirname, 'student-ui.js'), 'utf8');
  const generate = sourceText.slice(sourceText.indexOf('function generateModule('), sourceText.indexOf('function renderDraft('));
  const render = sourceText.slice(sourceText.indexOf('function renderLesson('), sourceText.indexOf('function stopReading('));
  const nodes = new Map();
  const node = () => ({ children: [], append(...v) { this.children.push(...v); }, replaceChildren(...v) { this.children = v; }, setAttribute() {}, focus() {} });
  const $ = id => { if (!nodes.has(id)) nodes.set(id, node()); return nodes.get(id); };
  let reviewed;
  const sandbox = { connected: true, activeCourse: () => reopened,
    activeLesson: () => ({ ...reopened.modules[0].lessons[0], module: reopened.modules[0] }),
    rows: c => c.modules.flatMap(m => m.lessons.map(l => ({ ...l, module: m }))),
    $, make: () => node(), button: (label, click) => ({ label, click }), select: () => node(), field: () => node(),
    startReading() {}, rememberLocation() {}, renderOutline() {}, renderProse() {}, quizUI: () => node(), studyCalendar: () => node(),
    emotion() {}, renderChat() {}, requestAnimationFrame() {}, transferAssessment: () => null, reviewHosted: (title, fields) => { reviewed = fields; },
  };
  vm.runInNewContext(generate + '\n' + render + '\nrenderLesson();', sandbox);
  const next = $('reader-bottom').children.find(item => item.label === 'Generate next module');
  next.click();
  assert.ok(Array.isArray(reviewed.sourceUrls), 'reviewed request retains source URLs');
  assert.deepEqual(Array.from(reviewed.sourceUrls), reviewedUrls);
  assert.equal(reviewed.moduleId, 'm2');
  assert.equal(JSON.stringify(reviewed).includes('private'), false);

  delete reopened.gatewaySourceUrls;
  next.click();
  assert.deepEqual(Array.from(reviewed.sourceUrls), [source.url]);
});

test('one reviewed hosted draft survives lock and restart, then becomes a course only after module approval', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'pending-course-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const passphrase = 'temporary passphrase';
  const connect = () => {
    const handlers = new Map();
    registerStudent({ handle: (name, fn) => handlers.set(name, fn), app: { getPath: () => root }, win: {}, dialog: {}, shell: {} });
    return handlers.get('student');
  };
  let command = connect();
  const { id } = await command('create', { name: 'Learner', passphrase });
  const sourceUrl = 'https://openstax.org/reference';
  const fields = { topic: 'Thermodynamics', level: 'beginner' };
  const begin = { approve: true, fields, minutes: 20, sourceUrls: [sourceUrl] };
  const { gatewayDraft } = await command('gateway-draft-create', begin);
  await assert.rejects(command('gateway-draft-create', begin), /Resume or discard/);
  await command('lock');
  command = connect();
  let restored = (await command('unlock', { id, passphrase })).state;
  assert.deepEqual(restored.gatewayDraft, gatewayDraft);
  assert.equal(restored.courses.length, 0);
  const outline = { title: 'Thermodynamics', modules: [{ id: 'm1', title: 'Work', objective: 'Explain energy transfer.', requires: [],
    lessons: [{ id: 'l1', minutes: 20, title: 'Compression', objective: 'Explain work done on a gas.' }] }] };
  const request = { outline, sources: [sourceUrl] };
  await assert.rejects(command('gateway-draft-save-outline', { ...request, draftId: 'stale' }), /saved outline changed/);
  await command('gateway-draft-save-outline', { ...request, draftId: gatewayDraft.id });
  await command('gateway-draft-approve', { draftId: gatewayDraft.id, approve: true });
  await command('lock');
  command = connect();
  restored = (await command('unlock', { id, passphrase })).state;
  assert.deepEqual(restored.gatewayDraft.outline, outline);
  assert.equal(restored.gatewayDraft.approved, true);
  assert.equal(restored.courses.length, 0);
  const excerpt = 'Energy crosses the boundary when work is done on the system.';
  const evidence = { id: 's-1234567890abcd', url: sourceUrl, title: 'Energy', publisher: 'OpenStax', locator: 'Energy transfer',
    excerpt, accessedAt: '2026-12-25T12:00:00Z', usage: 'Reference', type: 'html', availability: 'retrieved' };
  const module = { moduleId: 'm1', lessons: [{ id: 'l1', body: excerpt, example: { text: 'Compressing a gas transfers work.' },
    assessment: { question: 'Does work transfer energy?', choices: ['Yes', 'No'], correct: 0, explanation: 'Work transfers energy.' },
    citations: [{ sourceId: evidence.id, quote: excerpt }] }] };
  const approval = { approve: true, draftId: gatewayDraft.id, module, sources: [evidence] };
  const saved = await command('gateway-approve-module', approval);
  assert.equal(saved.gatewayDraft, undefined);
  assert.equal(saved.courses[0].modules[0].lessons[0].body, excerpt);
  await assert.rejects(command('gateway-approve-module', approval), /saved outline changed/);
  const encrypted = await fs.readFile(path.join(root, 'student-profiles', id, 'learning.json'), 'utf8');
  assert.equal(encrypted.includes(outline.title), false);
});

test('a saved draft requests a single outline and carries the returned evidence into its stored state', async () => {
  const source = await fs.readFile(path.join(__dirname, 'student-ui.js'), 'utf8');
  const workflow = source.slice(source.indexOf('async function finishHostedOutline('), source.indexOf('function reviewHosted('));
  const saved = { id: 'saved-draft', fields: { topic: 'AVL trees', level: 'beginner' }, sources: ['https://ocw.mit.edu/example'] };
  const resultOutline = { title: 'AVL trees' };
  const retrieved = 'https://www.cs.cornell.edu/example';
  const calls = [];
  const sandbox = {
    profile: {}, data: { gatewayDraft: saved }, openView: () => {},
    async gatewayTask(operation, fields) {
      calls.push(['gateway', operation, fields]);
      return { events: [{ type: 'source', data: { url: retrieved } }, { type: 'outline', data: { draft: resultOutline } }] };
    },
    async update(name, payload) { calls.push(['local', name, payload]); },
  };
  await vm.runInNewContext(workflow + '\nlet hostedDraft; finishHostedOutline(data.gatewayDraft);', sandbox);
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [
    ['gateway', 'outline', { ...saved.fields, sourceUrls: saved.sources }],
    ['local', 'gateway-draft-save-outline', { draftId: saved.id, outline: resultOutline, sources: [retrieved] }],
  ]);
});
