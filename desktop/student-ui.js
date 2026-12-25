'use strict';
const $ = id => document.getElementById(id);
const make = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
};
let profile, data, registry = {}, hosted = false, view = 'library', creating = false, working = false;
let draft, draftMount, planning, freeChat = false, shelfCollapsed = false;
let passage = '', lessonContext = true, reveal = false, retryInput, stream, scrollTimer, noticeTimer;
const modulesOpen = new Map(), dark = matchMedia('(prefers-color-scheme: dark)');
let emotionTimer;
const visuals = window.StudyVisuals;
const freshPlan = () => ({ topic: '', goal: '', level: 'Starting out', minutes: 25, deadline: '', syllabus: '', syllabusName: '' });
const backdropVariant = () => localStorage.getItem('student-backdrop') === 'veil' ? 'veil' : 'grain';
const paintBackdrop = id => visuals.backdrop($(id), backdropVariant());
visuals.icons();
paintBackdrop('auth-backdrop');
const action = (name, payload) => study.action(name, payload);
const showError = error => {
  const message = String(error?.message || error).replace(/^Error invoking remote method '[^']+': Error: /, '');
  if ($('dialog').open) {
    $('dialog-error').textContent = message;
    $('dialog-error').hidden = false;
    return;
  }
  const node = $('notice');
  node.textContent = message;
  node.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { node.hidden = true; }, 5200);
};
const run = operation => Promise.resolve().then(operation).catch(showError);
const button = (label, callback, kind) => {
  const result = make('button', label, kind);
  result.type = 'button';
  result.onclick = () => run(callback);
  return result;
};
const field = (label, node) => {
  const result = make('label', label);
  node.setAttribute('aria-label', label);
  result.append(node);
  return result;
};
const input = (value = '', type = 'text', limit = 100) => {
  const result = make('input'); result.type = type; result.value = value; result.maxLength = limit; return result;
};
const area = (value = '', limit = 16000, rows = 4) => {
  const result = make('textarea'); result.value = value; result.maxLength = limit; result.rows = rows; return result;
};
const select = (values, value) => {
  const node = make('select');
  for (const [key, label] of values.map(item => Array.isArray(item) ? item : [item, item])) {
    const option = make('option', label); option.value = key; node.append(option);
  }
  node.value = value;
  return node;
};
const activeCourse = () => data?.courses.find(item => item.id === data.activeCourse);
const rows = item => item.modules.flatMap(module => module.lessons.map(lesson => ({ ...lesson, module })));
const activeLesson = () => activeCourse() && rows(activeCourse()).find(item => item.id === activeCourse().activeLesson);
const activeThread = () => data?.threads.find(item => item.id === data.activeThread);
const activeChat = () => {
  const row = activeThread();
  return row && (view === 'conversation' ? !row.courseId : row.courseId === data.activeCourse) ? row : null;
};
function emotion(value) {
  clearTimeout(emotionTimer);
  document.body.dataset.pip = value;
  if (value === 'happy' || value === 'concerned') {
    emotionTimer = setTimeout(() => { document.body.dataset.pip = view === 'workspace' ? 'reading' : 'idle'; }, 2200);
  }
}
async function update(name, payload) { data = await action(name, payload); refreshShelf(); return data; }
function modal(title, ...children) {
  $('dialog-title').textContent = title;
  $('dialog-error').textContent = '';
  $('dialog-error').hidden = true;
  $('dialog-body').replaceChildren(...children);
  if (!$('dialog').open) $('dialog').showModal();
}
$('close-dialog').onclick = () => $('dialog').close();
function confirmAction(title, detail, label, job) {
  modal(title, make('p', detail), button(label, async () => { await job(); $('dialog').close(); }, 'primary'));
}
function preferences() {
  if (!data) return;
  document.documentElement.dataset.theme = data.theme === 'system' ? (dark.matches ? 'dark' : 'light') : data.theme;
  $('pip-overlay').hidden = !data.pip.visible;
  Object.assign($('pip-scene').dataset, { hat: data.pip.hat, glasses: data.pip.glasses, size: data.pip.size });
  document.body.dataset.motion = data.pip.motion ? 'on' : 'off';
  $('player').style.setProperty('--index', data.panes.index);
  $('player').style.setProperty('--assistant', data.panes.assistant);
}
dark.addEventListener('change', preferences);

async function profileList() {
  const profiles = await action('profiles');
  $('profiles-list').replaceChildren(...profiles.map(row => {
    const option = make('option', row.name); option.value = row.id; return option;
  }));
  $('profiles-list').value = profiles.find(row => row.id === localStorage.getItem('last-profile'))?.id || profiles[0]?.id || '';
  $('toggle-profile').hidden = !profiles.length;
  profileMode(!profiles.length);
}
function profileMode(create) {
  creating = create;
  $('profile-title').textContent = create ? 'Create a local profile' : 'Open your local profile';
  $('existing-label').hidden = create;
  $('name-label').hidden = !create;
  $('profile-name').required = create;
  $('passphrase').minLength = create ? 8 : 0;
  $('passphrase').autocomplete = create ? 'new-password' : 'current-password';
  $('profile-submit').textContent = create ? 'Create profile' : 'Unlock profile';
  $('toggle-profile').textContent = create ? 'Use an existing profile' : 'Create a local profile';
  $('profile-error').textContent = '';
}
$('toggle-profile').onclick = () => profileMode(!creating);
$('profile-form').onsubmit = async event => {
  event.preventDefault();
  const submit = $('profile-submit');
  if (submit.disabled) return;
  submit.disabled = true;
  try {
    const isNewProfile = creating;
    profile = await action(isNewProfile ? 'create' : 'unlock', {
      id: $('profiles-list').value, name: $('profile-name').value, passphrase: $('passphrase').value,
    });
    data = profile.state;
    if (isNewProfile) data = await action('settings', { theme: 'dark' });
    lessonContext = true;
    localStorage.setItem('last-profile', profile.id);
    $('passphrase').value = '';
    $('profile-name').value = '';
    const status = await action('status');
    registry = status.sources; hosted = status.hosted;
    $('navigation').hidden = false; $('lock').hidden = false; $('gateway').hidden = true;
    $('lock').textContent = 'Lock ' + profile.name;
    preferences();
    visuals.unmount($('auth-backdrop'));
    const thread = activeThread();
    openView(thread && !thread.courseId ? 'conversation' : activeCourse() ? 'workspace' : 'conversation');
  } catch (error) {
    $('profile-error').textContent = error.message.replace(/^Error invoking remote method '[^']+': Error: /, '');
  } finally { submit.disabled = false; }
};
$('lock').onclick = () => run(async () => {
  await action('lock');
  profile = data = draft = null;
  emotion('idle');
  planning = null; freeChat = false; shelfCollapsed = false;
  if (draftMount) visuals.unmount(draftMount);
  draftMount = null;
  visuals.unmount($('shelf-history'));
  visuals.unmount($('chat-backdrop'));
  if ($('chat-start-content')) visuals.unmount($('chat-start-content'));
  passage = ''; retryInput = null; stream = null; working = false;
  clearTimeout(scrollTimer);
  clearTimeout(noticeTimer);
  $('notice').hidden = true;
  $('notice').textContent = '';
  $('chat-status').textContent = '';
  if ($('dialog').open) $('dialog').close();
  $('article').replaceChildren(); $('outline').replaceChildren(); $('transcript').replaceChildren();
  $('article').dataset.selected = '';
  $('reader-bottom').replaceChildren(); $('context').replaceChildren(); $('question').value = '';
  $('page').replaceChildren(); $('player').hidden = true; $('page').hidden = true;
  $('navigation').hidden = true; $('lock').hidden = true; $('gateway').hidden = false;
  $('conversation-shelf').hidden = true;
  document.body.classList.remove('has-shelf');
  document.querySelector('.skip').href = '#gateway';
  paintBackdrop('auth-backdrop');
  await profileList(); $('passphrase').focus();
});
function openView(name) {
  if (working && name !== 'workspace' && name !== 'conversation') { showError('Stop the reply before switching sections.'); return; }
  view = name;
  if (name === 'workspace' && !activeCourse()) view = 'conversation';
  if (draftMount) { visuals.unmount(draftMount); draftMount = null; }
  for (const item of $('navigation').querySelectorAll('button')) {
    if (item.dataset.view === view) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  }
  const player = ['workspace', 'conversation'].includes(view);
  $('page').hidden = player;
  $('player').hidden = !player;
  $('player').classList.toggle('chat-only', view === 'conversation');
  document.body.dataset.view = view;
  document.querySelector('.skip').href = view === 'workspace' ? '#reader' : view === 'conversation' ? '#transcript' : '#page';
  refreshShelf();
  if (player) {
    if (view === 'workspace') renderLesson();
    else renderChat();
  } else {
    visuals.unmount($('chat-backdrop'));
    const sheet = make('section', undefined, 'sheet');
    const title = make('h1', { library: 'My learning', planner: 'Plan a course', chats: 'Chats', settings: 'Settings' }[view]);
    title.id = 'page-title';
    sheet.append(title);
    $('page').replaceChildren(sheet);
    $('page').scrollTop = 0;
    ({ library: libraryPage, planner: plannerPage, chats: chatPage, settings: settingsPage })[view](sheet);
  }
}
for (const item of $('navigation').querySelectorAll('button')) item.onclick = () => openView(item.dataset.view);
function refreshShelf() {
  const visible = Boolean(profile && data) && view !== 'workspace' && !shelfCollapsed;
  $('conversation-shelf').hidden = !visible;
  $('shelf-toggle').setAttribute('aria-expanded', String(visible));
  document.body.classList.toggle('has-shelf', visible);
  if (visible) visuals.shelf($('shelf-history'), { threads: data.threads, active: data.activeThread, onOpen: id => run(() => openThread(id)) });
}
async function openThread(id) {
  if (working) throw Error('Stop the reply before switching conversations.');
  const row = data.threads.find(thread => thread.id === id);
  if (!row) return;
  if (row.courseId) await update('navigate', { courseId: row.courseId });
  await update('thread-open', { id: row.id });
  passage = ''; lessonContext = true; freeChat = true;
  openView(row.courseId ? 'workspace' : 'conversation');
  focusChat();
}
$('shelf-new').onclick = () => run(() => newChat(false));
$('shelf-plan').onclick = () => openView('planner');
$('shelf-toggle').onclick = () => { shelfCollapsed = !shelfCollapsed; refreshShelf(); };
document.addEventListener('keydown', event => {
  if ((!event.ctrlKey && !event.metaKey) || event.altKey || !profile || $('dialog').open) return;
  const command = event.key.toLowerCase();
  if (command === 'n') {
    event.preventDefault();
    run(() => newChat(false));
  }
  if (command === 'k') {
    event.preventDefault();
    if (view === 'workspace') { openView('chats'); $('page').querySelector('input[type=search]')?.focus(); }
    else {
      shelfCollapsed = false;
      refreshShelf();
      requestAnimationFrame(() => $('conversation-search')?.focus());
    }
  }
});
function libraryPage(root) {
  root.append(button('Plan a new course', () => { draft = null; planning = null; openView('planner'); }, 'primary'));
  if (!data.courses.length) root.append(make('p', 'Your approved courses will appear here.', 'muted'));
  for (const course of data.courses) {
    const row = make('section', undefined, 'list-row row spread');
    const details = make('div'), lessons = rows(course);
    details.append(make('h2', course.title), make('p', lessons.filter(item => course.progress[item.id]?.complete).length + ' of ' + lessons.length + ' lessons complete', 'muted'));
    const controls = make('div', undefined, 'row');
    controls.append(button('Continue learning', async () => {
      await update('navigate', { courseId: course.id }); openView('workspace');
    }), button('Remove course', () => confirmAction('Remove this course?', 'This removes its local progress, notes, excerpts and course chats. Original documents stay where they are.',
      'Remove course', async () => { await update('course-delete', { courseId: course.id }); openView('library'); }), 'quiet'));
    row.append(details, controls);
    root.append(row);
  }
}
function plannerPage(root) {
  if (draft) {
    const artifact = make('section', undefined, 'planning-artifact');
    artifact.append(make('div', 'Pip · Curriculum draft', 'planning-speaker'), make('h2', 'Review your curriculum'),
      make('p', 'Edit the outline and schedule before adding this course to My learning.', 'muted'));
    renderDraft(artifact);
    root.append(artifact);
    return;
  }
  draftMount = make('div');
  root.append(draftMount);
  visuals.planner(draftMount, {
    initial: planning || freshPlan(),
    onChange: value => { planning = value; },
    pickSyllabus: () => action('pick-syllabus'),
    onDraft: async value => {
      const owner = profile;
      const next = await action('draft', value);
      if (profile !== owner || view !== 'planner') return;
      draft = next;
      openView('planner');
    },
  });
  for (const course of data.courses) {
    const row = make('section', undefined, 'list-row row spread');
    row.append(make('h2', course.title), button('Edit course or timetable', () => { draft = structuredClone(course); openView('planner'); }));
    root.append(row);
  }
}
function renderDraft(root) {
  const title = input(draft.title), goal = input(draft.goal, 'text', 300), deadline = input(draft.deadline, 'date');
  const level = select(['Starting out', 'Some experience', 'Reviewing'], draft.level);
  const time = input(draft.minutes, 'number'); time.min = 5; time.max = 120;
  const grid = make('div', undefined, 'field-grid');
  const bind = (node, target, key, read = () => node.value) => { node.oninput = () => { target[key] = read(); }; };
  bind(title, draft, 'title'); bind(goal, draft, 'goal'); bind(level, draft, 'level'); bind(deadline, draft, 'deadline');
  bind(time, draft, 'minutes', () => Number(time.value));
  grid.append(field('Course title', title), field('Goal', goal), field('Minutes per day', time),
    field('Target date (optional)', deadline), field('Experience', level));
  root.append(make('p', 'Review the sequence and lesson content before adding this course to your library.'), grid);
  for (const [index, mod] of draft.modules.entries()) {
    const box = make('section', undefined, 'draft-module'), name = input(mod.title);
    bind(name, mod, 'title');
    box.append(field('Module ' + (index + 1), name));
    for (const [position, lesson] of mod.lessons.entries()) {
      const item = make('details', undefined, 'draft-lesson');
      const titleField = input(lesson.title), objective = input(lesson.objective, 'text', 450), body = area(lesson.body, 14000, 5);
      const example = area(lesson.example, 4000, 3), duration = input(lesson.minutes, 'number');
      duration.min = 5; duration.max = 120;
      const type = select(['Reading', 'Practice', 'Quiz'], lesson.type);
      const summary = make('summary', lesson.title + ' · ' + lesson.minutes + ' min');
      bind(titleField, lesson, 'title', () => { summary.textContent = titleField.value; return titleField.value; });
      bind(objective, lesson, 'objective'); bind(body, lesson, 'body'); bind(example, lesson, 'example');
      bind(duration, lesson, 'minutes', () => Number(duration.value)); bind(type, lesson, 'type');
      const actions = make('div', undefined, 'row');
      if (position) actions.append(button('Move up', () => {
        [mod.lessons[position - 1], mod.lessons[position]] = [lesson, mod.lessons[position - 1]];
        openView('planner');
      }));
      if (mod.lessons.length > 1 || draft.modules.length > 1) actions.append(button('Remove lesson', () => {
        mod.lessons.splice(position, 1);
        if (!mod.lessons.length) draft.modules.splice(index, 1);
        for (const row of rows(draft)) {
          const original = row.module.lessons.find(record => record.id === row.id);
          original.requires = original.requires.filter(key => key !== lesson.id);
        }
        openView('planner');
      }));
      const editor = make('div', undefined, 'field-grid');
      editor.append(field('Lesson title', titleField), field('Objective', objective), field('Minutes', duration), field('Type', type),
        combined(field('Article', body)), combined(field('Worked example', example)));
      const earlier = rows(draft).filter((row, i, all) => i < all.findIndex(candidate => candidate.id === lesson.id));
      const options = [['', 'None'], ...earlier.map(row => [row.id, row.title])];
      if (lesson.requires[0] && !options.some(([key]) => key === lesson.requires[0])) options.push([lesson.requires[0], 'Moved prerequisite · reorder or remove']);
      const required = select(options, lesson.requires[0] || '');
      required.oninput = () => { lesson.requires = required.value ? [required.value] : []; };
      editor.append(field('Required lesson', required));
      const source = select([['', 'No verified source'], ...Object.entries(registry).map(([key, item]) => [key, item.publisher + ' · ' + item.locator])], lesson.sources[0] || '');
      source.onchange = () => { lesson.sources = source.value ? [source.value] : []; };
      editor.append(combined(field('Reference', source)));
      if (lesson.quiz) {
        const q = lesson.quiz, checkpoint = make('details', undefined, 'full');
        const prompt = input(q.question, 'text', 450), answer = select(q.choices.map((_, i) => [i, 'Choice ' + (i + 1)]), String(q.correct));
        const explanation = area(q.explanation, 900, 2);
        bind(prompt, q, 'question'); bind(answer, q, 'correct', () => Number(answer.value)); bind(explanation, q, 'explanation');
        checkpoint.append(make('summary', 'Edit checkpoint'), field('Question', prompt));
        q.choices.forEach((value, i) => {
          const option = input(value, 'text', 200);
          option.oninput = () => { q.choices[i] = option.value; };
          checkpoint.append(field('Choice ' + (i + 1), option));
        });
        checkpoint.append(field('Correct choice', answer), field('Answer explanation', explanation), button('Remove checkpoint', () => {
          lesson.quiz = null; openView('planner');
        }, 'quiet'));
        editor.append(checkpoint);
      } else editor.append(button('Add a checkpoint', () => {
        lesson.quiz = { question: '', choices: ['', '', ''], correct: 0, explanation: '' }; openView('planner');
      }, 'quiet'));
      item.append(summary, editor, actions); box.append(item);
    }
    box.append(button('Add lesson', () => {
      mod.lessons.push(newLesson()); openView('planner');
    }, 'quiet'));
    root.append(box);
  }
  const commands = make('div', undefined, 'row draft-actions');
  commands.append(button('Add module', () => {
    draft.modules.push({ id: crypto.randomUUID(), title: 'New module', lessons: [newLesson()] }); openView('planner');
  }), button('Preview timetable', async () => {
    const days = await action('plan-draft', draft);
    modal('Draft timetable', timetableList(days, draft.deadline), button('Back to draft', () => $('dialog').close(), 'primary'));
  }), button('Discard draft', () => { draft = null; openView('planner'); }, 'quiet'), button('Approve course', async () => {
    await update('course-save', draft); draft = null; planning = null; openView('workspace');
  }, 'primary'));
  root.append(commands);
  const existing = data.courses.find(item => item.id === draft.id);
  if (existing) root.append(button('Review timetable', () => showPlan(existing, draft.minutes, draft.deadline), 'quiet'));
}
function combined(node) { node.classList.add('full'); return node; }
function newLesson() {
  return { id: crypto.randomUUID(), title: 'New lesson', objective: 'Describe the main idea in your own words.', body: 'Add your course explanation.',
    type: 'Reading', minutes: 25, example: '', requires: [], sources: [], quiz: null };
}
function timetableList(days, deadline) {
  const content = make('div');
  if (deadline) {
    const remaining = Math.max(0, Math.ceil((Date.parse(deadline + 'T23:59:59') - Date.now()) / 86400000));
    content.append(make('p', days.length > remaining ? 'The suggested timetable extends past your target date. Increase daily time or move the date.' : 'This schedule fits before your target date.'));
  }
  if (!days.length) content.append(make('p', 'You have no remaining lessons or revisions due.'));
  for (const [index, day] of days.entries()) {
    content.append(make('h3', 'Day ' + (index + 1) + ' · ' + day.minutes + ' min'));
    const list = make('ul');
    for (const item of day.items) list.append(make('li', (item.revision ? 'Review: ' : '') + item.title + ' · ' + item.minutes + ' min'));
    content.append(list);
  }
  return content;
}
async function showPlan(course, minutes = course.minutes, deadline = course.deadline) {
  const days = await action('plan', { courseId: course.id, minutes });
  const content = timetableList(days, deadline);
  if (course.timetable) content.prepend(make('p', 'Last accepted ' + new Date(course.timetable.accepted).toLocaleDateString() + '.', 'muted'));
  const limit = input(minutes, 'number'); limit.min = 5; limit.max = 120;
  content.append(field('Minutes available per day', limit), button('Preview new limit', () => showPlan(course, Number(limit.value), deadline)));
  modal('Suggested timetable', content, button('Dismiss', () => $('dialog').close()), button('Accept timetable', async () => {
    await update('plan-accept', { courseId: course.id, minutes });
    if (draft?.id === course.id) draft.minutes = minutes;
    $('dialog').close();
  }, 'primary'));
}
async function openLesson(key, override = false) {
  const course = activeCourse(), lesson = rows(course).find(item => item.id === key);
  if (!override && lesson.requires.some(id => !course.progress[id]?.complete)) {
    const required = rows(course).filter(item => lesson.requires.includes(item.id) && !course.progress[item.id]?.complete);
    confirmAction('A lesson comes first', 'Recommended preparation: ' + required.map(item => item.title).join(', ') + '.',
      'Open this lesson anyway', () => openLesson(key, true));
    return;
  }
  passage = ''; lessonContext = true; reveal = false;
  $('article').dataset.selected = '';
  await update('navigate', { courseId: course.id, lessonId: key });
  $('player').classList.remove('outline-open');
  renderLesson();
  $('lesson-title').focus({ preventScroll: true });
}
function renderOutline(course, lesson) {
  const root = $('outline'), header = make('div', undefined, 'index-head');
  const all = rows(course), finished = all.filter(item => course.progress[item.id]?.complete).length;
  const progress = make('progress'); progress.max = all.length; progress.value = finished;
  progress.setAttribute('aria-label', 'Course progress');
  header.append(make('h2', course.title), progress, make('div', finished + ' of ' + all.length + ' complete', 'muted'),
    button('Timetable', () => showPlan(course), 'quiet'));
  root.replaceChildren(header);
  for (const [index, mod] of course.modules.entries()) {
    const group = make('details'), list = make('div', undefined, 'index-list');
    group.open = modulesOpen.get(mod.id) ?? mod.lessons.some(row => row.id === lesson.id);
    group.ontoggle = () => modulesOpen.set(mod.id, group.open);
    group.append(make('summary', (index + 1) + '. ' + mod.title));
    for (const item of mod.lessons) {
      const done = course.progress[item.id]?.complete, locked = item.requires.some(id => !course.progress[id]?.complete);
      const choose = button('', () => openLesson(item.id), 'index-item');
      const glyph = make('span', done ? '✓' : item.id === lesson.id ? '●' : '○');
      glyph.setAttribute('aria-hidden', 'true');
      const label = make('span', item.title);
      label.append(make('small', done ? item.type + ' · Complete' : locked ? item.type + ' · Prerequisite' : item.type));
      choose.append(glyph, label);
      if (item.id === lesson.id) choose.setAttribute('aria-current', 'step');
      list.append(choose);
    }
    group.append(list); root.append(group);
  }
}
function sourceButton(key) {
  const source = registry[key];
  return source && button(source.publisher + ' · ' + source.locator + ' ↗', () => action('source', { id: key }), 'source-button');
}
function renderLesson(restore = true) {
  const course = activeCourse(), lesson = activeLesson();
  if (!course || !lesson) { openView('library'); return; }
  const record = course.progress[lesson.id] || {};
  const article = $('article'), scroll = $('reading-scroll'), currentScroll = scroll.scrollTop;
  renderOutline(course, lesson);
  const title = make('h1', lesson.title); title.id = 'lesson-title'; title.tabIndex = -1;
  article.replaceChildren(make('div', course.title + ' / ' + lesson.module.title, 'crumb'),
    title, make('div', lesson.type + ' · ' + lesson.minutes + ' min', 'lesson-meta'),
    make('h2', 'Learning objective'), make('p', lesson.objective, 'objective'));
  for (const paragraph of lesson.body.split(/\n\s*\n/)) article.append(make('p', paragraph));
  if (lesson.example) article.append(make('h2', 'Worked example'), make('p', lesson.example, 'example'));
  if (lesson.title === 'AVL rotations' && lesson.sources.includes('avl')) {
    const diagram = make('pre', '      30                 20\n     /                  /  \\\n    20       →         10  30\n   /\n  10', 'diagram');
    diagram.setAttribute('role', 'img');
    diagram.setAttribute('aria-label', 'Rotate right at 30. The new root is 20, with left child 10 and right child 30.');
    article.append(diagram);
  }
  if (lesson.quiz) article.append(quizUI(course, lesson, record));
  if (lesson.sources.length) {
    article.append(make('h2', 'Sources'));
    for (const key of lesson.sources) {
      const link = sourceButton(key);
      if (link) article.append(link, make('small', registry[key].type + ' · ' + registry[key].license, 'muted'));
    }
  } else article.append(make('p', 'Learner-authored material · No verified external source is attached.', 'muted'));
  if (lesson.locator) {
    article.append(make('p', (course.syllabusName || 'Local syllabus outline') + ' · ' + lesson.locator, 'muted'));
  }
  const rating = select(['Easy', 'About right', 'Hard'], record.difficulty || 'About right');
  rating.onchange = () => run(() => progressChange(course, lesson, 'difficulty', rating.value));
  const ratingRow = field('How did this lesson feel?', rating);
  article.append(ratingRow);
  const all = rows(course), index = all.findIndex(row => row.id === lesson.id), navigation = $('reader-bottom');
  const previous = button('← Previous', () => openLesson(all[index - 1].id));
  previous.disabled = !index;
  const next = button('Next →', () => openLesson(all[index + 1].id));
  next.disabled = index === all.length - 1;
  const done = button(record.complete ? 'Undo completion' : 'Mark complete', async () => {
    await progressChange(course, lesson, 'complete', !record.complete);
    renderLesson(false);
    emotion(record.complete ? 'reading' : 'happy');
    $('reader-bottom').children[1].focus();
  }, 'primary');
  navigation.replaceChildren(previous, done, next);
  emotion('reading');
  renderChat();
  requestAnimationFrame(() => { scroll.scrollTop = restore ? record.scroll || 0 : currentScroll; positionPip(); });
}
function progressChange(course, lesson, fieldName, value) {
  return update('progress', { courseId: course.id, lessonId: lesson.id, field: fieldName, value });
}
function quizUI(course, lesson, record) {
  const quiz = lesson.quiz, form = make('form'), group = make('fieldset', undefined, 'quiz');
  group.append(make('legend', 'Checkpoint'), make('p', quiz.question));
  const last = reveal ? record.attempts?.at(-1) : null;
  if (!last && record.attempts?.length) {
    const attempts = record.attempts.length;
    group.append(make('p', attempts + (attempts === 1 ? ' attempt' : ' attempts') + ' · Latest ' +
      (record.attempts.at(-1).correct ? 'correct' : 'incorrect'), 'muted'),
    button('Review last answer', () => { reveal = true; renderLesson(false); $('quiz-feedback').focus({ preventScroll: true }); }, 'quiet'));
  }
  for (const [index, choice] of quiz.choices.entries()) {
    const radio = input(index, 'radio'); radio.name = 'choice'; radio.value = index;
    radio.checked = index === last?.choice; radio.disabled = !!last; radio.required = true;
    const label = make('label', undefined, 'choice'); label.append(radio, make('span', choice)); group.append(label);
  }
  if (last) {
    const feedback = make('p', (last.correct ? 'Correct. ' : 'Try again. ') + quiz.explanation);
    feedback.id = 'quiz-feedback'; feedback.tabIndex = -1; feedback.setAttribute('role', 'status');
    group.append(feedback, button('Retry checkpoint', () => {
      reveal = false; renderLesson(false); $('article').querySelector('[name=choice]').focus();
    }));
  } else {
    const submit = make('button', 'Check answer', 'primary');
    submit.type = 'submit';
    group.append(submit);
  }
  form.append(group);
  form.onsubmit = event => {
    event.preventDefault();
    const submit = form.querySelector('button[type=submit]'); submit.disabled = true;
    run(async () => {
      try {
        await progressChange(course, lesson, 'answer', Number(new FormData(form).get('choice')));
        reveal = true; renderLesson(false);
        emotion(activeCourse().progress[lesson.id].attempts.at(-1).correct ? 'happy' : 'concerned');
        $('quiz-feedback').focus({ preventScroll: true });
      } finally { submit.disabled = false; }
    });
  };
  return form;
}
function positionPip() {
  const scroll = $('reading-scroll'), overlay = $('pip-overlay');
  if (!data || overlay.hidden || view !== 'workspace') return;
  const reader = $('reader').getBoundingClientRect();
  const area = scroll.getBoundingClientRect();
  const paragraphs = [...$('article').querySelectorAll('p, .diagram')];
  const focusLine = area.top + area.height * .34;
  const anchor = paragraphs.find(row => {
    const box = row.getBoundingClientRect(); return box.top <= focusLine && box.bottom >= area.top;
  });
  const height = overlay.getBoundingClientRect().height || 94;
  const rect = anchor?.getBoundingClientRect();
  const anchorY = rect && !data.pip.pin ? (Math.max(area.top, rect.top) + Math.min(area.bottom, rect.bottom)) / 2 : focusLine;
  const position = Math.max(area.top + height / 2 + 8, Math.min(area.bottom - height / 2 - 8, anchorY));
  $('reader').style.setProperty('--pip-top', (position - reader.top) + 'px');
}
$('reading-scroll').addEventListener('scroll', () => {
  positionPip();
  const course = activeCourse(), lesson = activeLesson();
  if (!course || !lesson || view !== 'workspace') return;
  clearTimeout(scrollTimer);
  const value = Math.round($('reading-scroll').scrollTop);
  scrollTimer = setTimeout(() => {
    if (!profile) return;
    run(async () => {
      await action('progress', { courseId: course.id, lessonId: lesson.id, field: 'scroll', value });
      const target = data?.courses.find(item => item.id === course.id);
      if (target) (target.progress[lesson.id] ||= { attempts: [] }).scroll = value;
    });
  }, 200);
});
window.addEventListener('resize', positionPip);
$('show-notes').onclick = () => {
  const course = activeCourse(), lesson = activeLesson();
  if (!lesson) return;
  const note = area(course.progress[lesson.id]?.note || '', 12000, 10);
  modal('Lesson notes', field(lesson.title, note), button('Save note', async () => {
    await progressChange(course, lesson, 'note', note.value); $('dialog').close();
  }, 'primary'));
};
function materials() {
  const course = activeCourse();
  if (!course) return;
  const content = make('div');
  if (!course.materials.length) content.append(make('p', 'Add a study document to keep a local excerpt with this course.'));
  for (const item of course.materials) {
    const block = make('details');
    block.append(make('summary', item.name), make('pre', item.text));
    if (item.truncated) block.append(make('p', 'Preview shortened to the first extracted text.', 'muted'));
    block.append(button('Use selected text in chat', () => {
      const selection = getSelection();
      const selected = selection?.anchorNode && block.contains(selection.anchorNode) ? selection.toString() : '';
      passage = (selected.trim() || item.text).slice(0, 400);
      $('dialog').close(); focusChat();
    }), button('Remove excerpt', async () => { await update('material-remove', { courseId: course.id, id: item.id }); materials(); }, 'quiet'));
    content.append(block);
  }
  const query = input('', 'search', 150), results = make('div');
  const search = button('Find educational references', async () => {
    const matches = await action('search', { query: query.value });
    results.replaceChildren(...matches.map(([key]) => sourceButton(key)));
    if (!matches.length) results.append(make('p', 'No verified sources in the local registry match that topic.'));
  });
  const webSearch = button('Search education sites online', () => {
    const term = query.value.trim();
    if (!term) { query.focus(); return; }
    modal('Review web search', make('p', 'Only this search phrase will be sent to the configured search service.'), make('pre', term),
      button('Search', async () => {
        const matches = await action('web-search', { query: term, confirm: true });
        const listing = make('div');
        if (!matches.length) listing.append(make('p', 'No relevant results from recognized educational domains were returned.'));
        for (const item of matches) listing.append(button(item.title + ' ↗', () => action('web-source', { id: item.id }), 'source-button'),
          make('p', item.publisher + ' · ' + item.availability, 'muted'));
        modal('Educational web results', listing, button('Back to materials', materials));
      }, 'primary'), button('Back', materials));
  });
  modal('Course materials', content, button('Add local document', async () => {
    await update('material', { courseId: course.id }); materials();
  }, 'primary'), make('h3', 'Verified reference library'), field('Search references', query), search, webSearch, results);
}
$('show-material').onclick = materials;
document.addEventListener('selectionchange', () => {
  const selection = getSelection();
  if (!selection?.anchorNode || selection.isCollapsed || !$('article').contains(selection.anchorNode) || !$('article').contains(selection.focusNode)) return;
  const selected = selection.toString().trim().slice(0, 400);
  $('article').dataset.selected = selected;
});
function selectContext() {
  const selected = getSelection()?.toString().trim() || $('article').dataset.selected || '';
  if (view === 'workspace' && selected) {
    passage = selected.slice(0, 400); $('article').dataset.selected = ''; renderContext(); return;
  }
  materials();
}
$('attach').onclick = selectContext;
function focusChat() {
  $('player').classList.remove('outline-open');
  $('player').classList.add('assistant-open');
  renderContext();
  $('question').focus();
}
$('toggle-assistant').onclick = focusChat;
$('pip-scene').onclick = () => { selectTextFromReader(); focusChat(); };
function selectTextFromReader() {
  const selected = $('article').dataset.selected;
  if (selected) { passage = selected; $('article').dataset.selected = ''; }
}
$('close-assistant').onclick = () => {
  $('player').classList.remove('assistant-open');
  $('toggle-assistant').focus();
};
$('toggle-outline').onclick = () => {
  $('player').classList.remove('assistant-open');
  $('player').classList.toggle('outline-open');
};
function renderContext() {
  const context = $('context'), lesson = view === 'workspace' && activeLesson();
  context.replaceChildren();
  if (lesson) {
    const chip = button((lessonContext ? lesson.title + ' ×' : 'Add lesson context'), () => {
      lessonContext = !lessonContext; renderContext(); $('question').focus();
    });
    chip.setAttribute('aria-label', lessonContext ? 'Remove lesson context: ' + lesson.title : 'Add lesson context');
    context.append(chip);
  }
  if (passage) context.append(button('Selected passage ×', () => { passage = ''; renderContext(); $('question').focus(); }));
}
function renderMessage(turn) {
  const node = make('article', undefined, 'turn ' + turn.role);
  node.append(make('strong', turn.role === 'user' ? 'You' : 'Pip · ' + (turn.origin || 'Lesson help'), 'speaker'));
  if (turn.contextLabel) node.append(make('small', turn.contextLabel, 'muted'));
  if (turn.role === 'assistant') renderProse(node, turn.text);
  else node.append(make('p', turn.text));
  for (const key of turn.sources || []) {
    const chip = sourceButton(key);
    if (chip) node.append(chip);
  }
  return node;
}
function renderProse(node, content) {
  function inline(element, value) {
    const pattern = /(\*\*[^*\n]+\*\*|`[^`\n]+`|(?<!\$)\$(?!\s)\S[^\n$]{0,239}(?<!\s)\$(?!\$))/g;
    for (const part of value.split(pattern)) {
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) element.append(make('strong', part.slice(2, -2)));
      else if (part.startsWith('`') && part.endsWith('`') && part.length > 2) element.append(make('code', part.slice(1, -1)));
      else if (/^\$[^$]+\$$/.test(part)) {
        const formula = make('span', undefined, 'formula');
        visuals.math(formula, part.slice(1, -1), false);
        element.append(formula);
      }
      else element.append(document.createTextNode(part));
    }
  }
  for (const [index, part] of content.split('```').entries()) {
    if (!part.trim()) continue;
    if (index % 2) {
      const block = make('pre');
      block.append(make('code', part.trim()));
      node.append(block);
      continue;
    }
    let list;
    for (const line of part.trim().split('\n')) {
      if (!line.trim()) { list = null; continue; }
      const formula = line.trim().match(/^\$\$([^$]{1,400})\$\$$/);
      if (formula) {
        const block = make('div', undefined, 'formula display-formula');
        visuals.math(block, formula[1], true);
        node.append(block);
        list = null;
        continue;
      }
      const marker = line.match(/^\s*(?:([-*])|(\d+)\.)\s+(.+)/);
      if (marker) {
        const type = marker[2] ? 'OL' : 'UL';
        if (list?.tagName !== type) { list = make(type.toLowerCase()); node.append(list); }
        const row = make('li'); inline(row, marker[3]); list.append(row);
      } else {
        list = null;
        const paragraph = make('p'); inline(paragraph, line); node.append(paragraph);
      }
    }
  }
}
function renderChat() {
  const transcript = $('transcript'), thread = activeChat();
  $('chat-mode').textContent = data.online && hosted ? 'Online study demo' : 'Lesson help';
  $('question').placeholder = view === 'workspace' ? 'Ask Pip about this lesson…' : 'Ask Pip or describe what you want to learn…';
  $('attach').hidden = view !== 'workspace';
  const wasNearEnd = transcript.scrollHeight - transcript.scrollTop - transcript.clientHeight < 70;
  const previousScroll = transcript.scrollTop;
  if ($('chat-start-content')) visuals.unmount($('chat-start-content'));
  transcript.replaceChildren();
  const emptyHome = view === 'conversation' && !thread?.turns.length && !working;
  $('player').classList.toggle('empty-chat', emptyHome);
  if (emptyHome) {
    paintBackdrop('chat-backdrop');
    const anchor = make('div'); anchor.id = 'chat-start-content';
    transcript.append(anchor);
    visuals.start(anchor, {
      onPlan: () => openView('planner'),
      onPrompt: text => { freeChat = true; $('question').value = text; $('question').focus(); },
    });
  } else visuals.unmount($('chat-backdrop'));
  if (!thread?.turns.length) {
    if (view === 'workspace') transcript.append(make('p', 'Ask about the lesson or ask Pip to help you practice.', 'muted'));
    if (view === 'workspace' && !working) {
      const starters = make('div', undefined, 'row');
      for (const prompt of ['Explain this', 'Show an example', 'Quiz me']) starters.append(button(prompt, () => {
        $('question').value = prompt; $('question').focus();
      }, 'quiet'));
      transcript.append(starters);
    }
  }
  for (const turn of thread?.turns || []) transcript.append(renderMessage(turn));
  renderContext();
  transcript.scrollTop = wasNearEnd ? transcript.scrollHeight : previousScroll;
}
async function newChat(courseContext = view === 'workspace') {
  const course = courseContext ? activeCourse() : null, lesson = courseContext ? activeLesson() : null;
  if (course || activeChat()?.turns.length || activeThread()?.courseId) await update('thread-new', { courseId: course?.id, lessonId: lesson?.id });
  if (!course) { freeChat = false; openView('conversation'); }
  else renderChat();
  $('question').value = '';
  focusChat();
}
$('chat-new').onclick = () => run(() => newChat());
$('chat-history').onclick = () => openView('chats');
function chatPage(root) {
  const filter = input('', 'search', 100), archived = make('input'); archived.type = 'checkbox';
  const top = make('div', undefined, 'row spread'), list = make('div');
  top.append(button('New standalone chat', () => newChat(false), 'primary'), field('Search chats', filter), field('Include archived', archived));
  root.append(top, list);
  function draw() {
    const query = filter.value.trim().toLowerCase();
    const matches = data.threads.filter(row => (archived.checked || !row.archived)
      && (row.title.toLowerCase().includes(query) || row.turns.some(turn => turn.text.toLowerCase().includes(query))));
    list.replaceChildren();
    if (!matches.length) list.append(make('p', 'No chats found.', 'muted'));
    for (const row of matches.sort((a, b) => b.updated - a.updated)) {
      const item = make('section', undefined, 'list-row row spread'), name = make('div');
      const course = data.courses.find(item => item.id === row.courseId);
      name.append(make('h2', row.title), make('p', (course?.title || 'Standalone chat') + (row.archived ? ' · Archived' : ''), 'muted'));
      const actions = make('div', undefined, 'row');
      actions.append(button('Open', () => openThread(row.id)), button('Rename', () => {
        const title = input(row.title, 'text', 80);
        modal('Rename chat', field('Chat title', title), button('Save name', async () => {
          await update('thread-edit', { id: row.id, title: title.value }); $('dialog').close(); draw();
        }, 'primary'));
      }, 'quiet'), button(row.archived ? 'Unarchive' : 'Archive', async () => {
        await update('thread-edit', { id: row.id, archived: !row.archived }); draw();
      }, 'quiet'), button('Export', () => action('thread-export', { id: row.id }), 'quiet'),
      button('Delete', () => confirmAction('Delete this chat?', 'Its conversation and local search entries will be removed.',
        'Delete chat', async () => { await update('thread-delete', { id: row.id }); draw(); }), 'quiet'));
      item.append(name, actions); list.append(item);
    }
  }
  filter.oninput = draw; archived.onchange = draw; draw();
}
function settingsPage(root) {
  const grid = make('div', undefined, 'field-grid');
  const theme = select([['system', 'Match device'], ['light', 'Light'], ['dark', 'Dark']], data.theme);
  const background = select([['grain', 'Amber grain'], ['veil', 'Dark veil']], backdropVariant());
  background.onchange = () => localStorage.setItem('student-backdrop', background.value);
  const bool = (label, checked, onChange) => {
    const checkbox = make('input'); checkbox.type = 'checkbox'; checkbox.checked = checked;
    checkbox.onchange = () => run(() => onChange(checkbox.checked));
    const row = make('label', undefined, 'choice'); row.append(checkbox, make('span', label)); return row;
  };
  const change = async payload => { await update('settings', payload); preferences(); };
  theme.onchange = () => run(() => change({ theme: theme.value }));
  const retention = select([[0, 'Keep until I delete'], [7, '7 days'], [30, '30 days'], [90, '90 days']], String(data.retention));
  retention.onchange = () => run(() => change({ retention: Number(retention.value) }));
  grid.append(field('Appearance', theme), field('Background effect', background), field('Chat retention (applied at unlock)', retention));
  const hat = select(['none', 'cap', 'grad', 'beanie'], data.pip.hat), glasses = select(['none', 'round', 'square', 'sun'], data.pip.glasses);
  const size = select(['small', 'normal'], data.pip.size);
  for (const [key, node] of Object.entries({ hat, glasses, size })) node.onchange = () => run(() => change({ pip: { [key]: node.value } }));
  root.append(grid, make('h2', 'Pip'), bool('Show Pip beside lessons', data.pip.visible, value => change({ pip: { visible: value } })),
    bool('Keep Pip in a fixed position', data.pip.pin, value => change({ pip: { pin: value } })),
    bool('Animate Pip', data.pip.motion, value => change({ pip: { motion: value } })));
  const wardrobe = make('div', undefined, 'field-grid');
  wardrobe.append(field('Hat', hat), field('Glasses', glasses), field('Pip size', size));
  root.append(wardrobe, make('h2', 'Online help'),
    make('p', hosted ? 'The temporary shared study demo uses reviewed excerpts and recent chat turns. Lesson help is available offline.' : 'The temporary study demo has ended. Lesson help is available offline.', 'muted'),
    bool('Offer online study help', data.online === true, value => change({ online: value })),
    make('h2', 'This device'),
    make('p', 'The passphrase unlocks encrypted course and chat storage on this device. Keep it somewhere safe. StudyPilot cannot reset it. Your original documents and exported files stay outside this profile.', 'muted'),
    button('Lock this profile', () => $('lock').click()));
}
function showWorking(value) {
  working = value; $('send').disabled = value; $('stop').hidden = !value || !data?.online;
  $('chat-new').disabled = value; $('retry').hidden = value || !retryInput;
}
async function sendQuestion(prepared) {
  if (working) return;
  const mode = data.online === true, thisProfile = profile;
  retryInput = null;
  showWorking(true);
  emotion('thinking');
  $('chat-status').textContent = mode ? 'Waiting for an online reply…' : 'Finding help in the lesson…';
  const transcript = $('transcript');
  if ($('chat-start-content')) {
    visuals.unmount($('chat-start-content'));
    $('chat-start-content').remove();
    $('player').classList.remove('empty-chat');
    visuals.unmount($('chat-backdrop'));
  }
  transcript.append(renderMessage({ role: 'user', text: prepared.question }));
  stream = make('p', '', 'turn assistant');
  stream.setAttribute('aria-label', 'Reply in progress');
  transcript.append(stream);
  transcript.scrollTop = transcript.scrollHeight;
  try {
    const next = await study.ask(prepared.ticket ? { ticket: prepared.ticket, publicOnly: true } : prepared);
    if (profile !== thisProfile || !next) return;
    data = next;
    refreshShelf();
    $('question').value = ''; passage = '';
    $('chat-status').textContent = '';
    emotion('happy');
    renderChat();
  } catch (error) {
    if (profile !== thisProfile) return;
    retryInput = prepared.question;
    $('chat-status').textContent = error.message.replace(/^Error invoking remote method '[^']+': Error: /, '');
    renderChat();
    emotion('concerned');
  } finally {
    if (profile === thisProfile) { stream = null; showWorking(false); }
  }
}
study.onChunk(chunk => {
  if (!stream) return;
  const transcript = $('transcript');
  const follow = transcript.scrollHeight - transcript.scrollTop - transcript.clientHeight < 70;
  stream.textContent += chunk;
  if (follow) transcript.scrollTop = transcript.scrollHeight;
});
async function prepareQuestion() {
  if (working) return;
  const question = $('question').value.trim();
  if (!question) return;
  const courseRequest = /^(?:please\s+)?(?:(?:i (?:want|would like|need) to|help me)\s+(?:learn|study)|(?:plan|create|build|make)\s+(?:me\s+)?(?:a\s+)?course\s+(?:on|about|for)|learn)\s+(.+)/i.exec(question);
  if (view === 'conversation' && (courseRequest || (!freeChat && !activeChat()?.turns.length && !/\?$/.test(question)))) {
    const topic = (courseRequest?.[1] || question).split('\n')[0].trim();
    planning = { ...freshPlan(), topic: topic.slice(0, 100), goal: question.slice(0, 300) };
    draft = null;
    $('question').value = '';
    openView('planner');
    return;
  }
  if (activeChat()?.archived) throw Error('Unarchive this chat before continuing it, or start a new one.');
  if (!activeChat()) await update('thread-new', {
    courseId: view === 'workspace' ? activeCourse()?.id : null,
    lessonId: view === 'workspace' ? activeLesson()?.id : null,
  });
  const input = { question, threadId: activeChat().id, selection: passage,
    lessonId: lessonContext && view === 'workspace' ? activeLesson()?.id : null };
  if (!data.online) { await sendQuestion(input); return; }
  const preview = await action('chat-prepare', input);
  const allowed = make('input'); allowed.type = 'checkbox';
  const check = make('label', undefined, 'choice');
  check.append(allowed, make('span', 'This request contains only public study material.'));
  const send = button('Send this text', async () => {
      $('dialog').close(); await sendQuestion({ ...input, ticket: preview.ticket });
  }, 'primary');
  send.disabled = true;
  allowed.onchange = () => { send.disabled = !allowed.checked; };
  modal('Review before sending', make('p', 'This text goes to StudyPilot’s temporary online demo. Keep private notes and personal details in lesson help.'),
    make('pre', preview.message), check, send);
}
$('composer').onsubmit = event => { event.preventDefault(); run(prepareQuestion); };
$('question').onkeydown = event => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); $('composer').requestSubmit(); }
};
$('stop').onclick = () => run(() => study.stop());
$('retry').onclick = () => { if (retryInput) { $('question').value = retryInput; run(prepareQuestion); } };
function installHandle(id, key, min, max, direction) {
  const handle = $(id);
  let start, current;
  const set = value => {
    current = Math.max(min, Math.min(max, value));
    $('player').style.setProperty('--' + key, current);
    positionPip();
  };
  const commit = () => run(() => update('settings', { panes: { ...data.panes, [key]: current } }));
  handle.onkeydown = event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    set(data.panes[key] + direction * (event.key === 'ArrowRight' ? 1 : -1));
    commit();
  };
  handle.onpointerdown = event => {
    if (event.button !== 0) return;
    start = { x: event.clientX, value: data.panes[key] };
    current = start.value;
    handle.setPointerCapture(event.pointerId);
  };
  handle.onpointermove = event => {
    if (start) set(Math.round(start.value + direction * (event.clientX - start.x) / $('player').clientWidth * 100));
  };
  handle.onlostpointercapture = () => { if (start) commit(); start = null; };
}
installHandle('index-handle', 'index', 12, 24, 1);
installHandle('assistant-handle', 'assistant', 25, 38, -1);
run(profileList);
