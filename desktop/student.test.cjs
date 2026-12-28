'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { registerStudent } = require('./student.cjs');
const { lessonReply } = require('./conversation.cjs');
const { Workspace } = require('./workspace.cjs');

test('student actions keep selected excerpts, search consent and chat deletion scoped to the unlocked profile', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'student-session-'));
  t.after(() => fs.rm(root, { force: true, recursive: true }));
  const file = path.join(root, 'syllabus.txt');
  await fs.writeFile(file, 'Advection moves a tracer with the flow.');
  let handlers = new Map(), queries = [];
  function connect() {
    handlers = new Map();
    registerStudent({
      handle: (name, fn) => handlers.set(name, fn), app: { getPath: () => root }, win: {},
      dialog: { showOpenDialog: async () => ({ canceled: false, filePaths: [file] }) },
      shell: { openExternal: async url => { assert.equal(url, 'https://ocw.mit.edu/education'); } },
      readMaterial: async filename => {
        const scope = new Workspace();
        await scope.select(path.dirname(filename));
        return { name: path.basename(filename), text: (await scope.read(path.basename(filename))).text };
      },
      searchWeb: async query => {
        queries.push(query);
        return { results: [
          { title: 'Advection notes', snippet: 'Transport example', url: 'https://ocw.mit.edu/education' },
          { title: 'Advection', snippet: 'Local network', url: 'https://127.0.0.1/' },
          { title: 'Irrelevant', snippet: 'Another subject', url: 'https://example.edu/research' },
          { title: 'Advection', snippet: 'Untrusted domain', url: 'https://fake-mit.edu.example.test/' },
        ] };
      },
    });
    return handlers.get('student');
  }
  let command = connect();
  await assert.rejects(command('pick-syllabus'), /unlock/i);
  const first = await command('create', { name: 'Student', passphrase: 'Temporary study phrase' });
  const draft = await command('draft', { topic: 'Advection', syllabus: 'Transport equations' });
  await assert.rejects(command('course-save', draft), /outline needs lesson content/i);
  draft.modules[0].lessons[0].body = 'Advection transports a quantity as fluid flows. Imagine a small patch of dye in a river moving with the water. A downstream observer sees the dye arrive later because the flow carried it.';
  await command('course-save', draft);
  const next = await command('material', { courseId: draft.id });
  assert.equal(next.courses[0].materials[0].text, 'Advection moves a tracer with the flow.');
  const evidence = await command('material-evidence', { courseId: draft.id, question: 'Advection tracer' });
  assert.equal(evidence.status, 'related');
  assert.match(evidence.hits[0].label, /syllabus.txt/);
  assert.equal(queries.length, 0);
  await assert.rejects(command('web-search', { query: 'Advection' }), /review/i);
  assert.equal(queries.length, 0);
  const [discovery, ...extra] = await command('web-search', { query: 'Advection', confirm: true });
  assert.equal(extra.length, 0);
  await command('web-source', { id: discovery.id });
  const thread = await command('thread-new', { courseId: draft.id });
  const before = thread.activeThread;
  await handlers.get('student-chat')({ threadId: before, question: 'Explain this' });
  await command('lock');
  await assert.rejects(command('web-source', { id: discovery.id }), /unlock/i);
  command = connect();
  const { state } = await command('unlock', { id: first.id, passphrase: 'Temporary study phrase' });
  assert.equal(state.courses[0].materials[0].name, 'syllabus.txt');
  assert.equal(state.threads[0].turns.length, 2);
  await command('thread-delete', { id: before });
  await command('material-remove', { courseId: draft.id, id: state.courses[0].materials[0].id });
  const removed = await command('material-evidence', { courseId: draft.id, question: 'Advection tracer' });
  assert.deepEqual(removed, { status:'unsupported', hits:[] });
  await command('lock');
  command = connect();
  const restored = await command('unlock', { id: first.id, passphrase: 'Temporary study phrase' });
  assert.deepEqual(restored.state.threads, []);
  assert.deepEqual(restored.state.courses[0].materials, []);
  assert.equal(await fs.readFile(file, 'utf8'), 'Advection moves a tracer with the flow.');
});

test('offline lesson replies abstain for unrelated facts and surface contradictory claims', () => {
  const lesson = { title:'AVL trees', body:'AVL trees keep each balance factor at most 1 in absolute value.' };
  assert.match(lessonReply('What is the AVL tree inventor birthday?',lesson), /do not support an answer/i);
  const reply = lessonReply('What balance factor is permitted in an AVL tree?',lesson,'AVL trees permit a balance factor of 2.');
  assert.match(reply, /passages disagree/i);
  assert.match(reply, /at most 1/);
  assert.match(reply, /factor of 2/);
  const paraphrased = {...lesson, body:'[Page 4]\nFor every vertex in an AVL tree the absolute difference between left and right subtree heights is at most one.'};
  const selected = 'An AVL tree balance factor of 2 is allowed.';
  const conflict = lessonReply('What balance factor is allowed in an AVL tree?',paraphrased,selected);
  assert.match(conflict,/passages disagree/);
  assert.match(conflict,/AVL trees · page 4/);
  assert.match(conflict,/Selected passage/);
  assert.doesNotMatch(lessonReply('What balance factor is allowed in an AVL tree?',paraphrased,
    'An AVL tree balance factor of 2 is allowed temporarily before rotation.'),/passages disagree/);
});
