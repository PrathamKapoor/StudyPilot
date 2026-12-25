'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { Profiles } = require('./profiles.cjs');
const { buildDraft, cleanCourse, studyPlan, sources, text, integer } = require('./learning.cjs');
const { hostedAvailable, hostedReply, reviewedText, lessonReply } = require('./conversation.cjs');
const { assertShareable } = require('./privacy.cjs');
const { approveModule } = require('./curriculum-approval.cjs');
const { reviewDue } = require('./adaptive.cjs');
const { configureGateway, gatewayRequest } = require('./gateway-client.cjs');
const DAY = 86400000;

function registerStudent({ handle, app, win, dialog, shell, readMaterial, searchWeb }) {
  const profiles = new Profiles(path.join(app.getPath('userData'), 'student-profiles'));
  let active, queue = Promise.resolve(), ticket, pending, lastAttempt = 0, lastCloud = 0;
  let discoveries = new Map(), lastSearch = 0, studySession = null, cloudToken = null, gatewayPending = null;
  let gatewayUrl = null;
  try { gatewayUrl = configureGateway(process.env.STUDYPILOT_GATEWAY_URL); } catch {}
  win.on?.('blur', () => { studySession = null; });
  const serial = action => {
    const result = queue.then(action);
    queue = result.catch(() => {});
    return result;
  };
  function requireActive() { if (!active) throw Error('Unlock a local profile first.'); return active; }
  function state() { return requireActive().state; }
  function course(key, data = state()) {
    const result = data.courses.find(item => item.id === key);
    if (!result) throw Error('Course unavailable.');
    return result;
  }
  function lesson(selected, key) {
    const result = selected.modules.flatMap(module => module.lessons).find(item => item.id === key);
    if (!result) throw Error('Lesson unavailable.');
    return result;
  }
  function thread(key, data = state()) {
    const result = data.threads.find(item => item.id === key);
    if (!result) throw Error('Chat unavailable.');
    return result;
  }
  async function update(change, purge = false) {
    const profile = requireActive(), next = structuredClone(profile.state);
    await change(next);
    await profiles.write(profile.id, next, purge);
    profile.state = next;
    return next;
  }
  async function activate(profile) {
    active = profile;
    try {
      if (profile.state.retention) {
        const cutoff = Date.now() - profile.state.retention * DAY;
        if (profile.state.threads.some(row => row.updated < cutoff)) await update(data => {
          data.threads = data.threads.filter(row => row.updated >= cutoff);
          if (!data.threads.some(row => row.id === data.activeThread)) data.activeThread = null;
        }, true);
      }
      return { id: profile.id, name: profile.name, state: profile.state };
    } catch (error) { profiles.lock(profile.id); active = null; throw error; }
  }
  function messageContext(input) {
    const row = thread(input.threadId);
    if (row.archived || row.turns.length > 78) throw Error('Start a new chat to continue.');
    const current = row.courseId && input.lessonId ? lesson(course(row.courseId), input.lessonId) : null;
    return { row, current, question: text(input.question, 550, true), selection: text(input.selection || '', 400) };
  }
  async function saveTurns(profile, id, question, answer, origin, sourceIds, contextLabel) {
    return serial(async () => {
      if (active !== profile) return null;
      return update(data => {
        const row = thread(id, data), at = Date.now();
        if (!row.turns.length && row.title === 'New chat') row.title = question.slice(0, 62);
        row.turns.push({ role: 'user', text: question, at, contextLabel },
          { role: 'assistant', text: answer, at, origin, sources: sourceIds });
        row.updated = at;
      });
    });
  }
  const actions = {
    profiles: () => profiles.list(),
    create: async input => {
      if (active) throw Error('Lock the current profile first.');
      return activate(await profiles.create(input.name, input.passphrase));
    },
    unlock: async input => {
      if (active) throw Error('Lock the current profile first.');
      if (Date.now() - lastAttempt < 750) throw Error('Wait a moment before trying again.');
      lastAttempt = Date.now();
      const profile = (await profiles.list()).find(item => item.id === input.id);
      if (!profile) throw Error('Unknown local profile.');
      return activate({ ...profile, state: await profiles.unlock(profile.id, input.passphrase) });
    },
    lock: () => {
      pending?.controller.abort(); gatewayPending?.abort(); cloudToken = null; ticket = null; studySession = null;
      if (active) profiles.lock(active.id);
      active = null; discoveries.clear(); return true;
    },
    status: () => { requireActive(); return { sources, hosted: hostedAvailable(), gatewayAvailable: !!gatewayUrl }; },
    draft: input => { requireActive(); return buildDraft(input); },
    'plan-draft': input => { requireActive(); return studyPlan(cleanCourse(input), {}); },
    'pick-syllabus': async () => {
      requireActive();
      return pickMaterial('Choose syllabus or course notes');
    },
    plan: input => {
      const selected = course(input.courseId);
      return studyPlan({ ...selected, minutes: input.minutes === undefined ? selected.minutes : integer(input.minutes, 5, 120) }, selected.progress);
    },
    'course-save': input => update(data => {
      const clean = cleanCourse(input);
      const existing = data.courses.findIndex(item => item.id === clean.id);
      if (existing < 0 && data.courses.length >= 24) throw Error('Export or remove a course before adding another.');
      const previous = data.courses[existing], first = clean.modules[0].lessons[0].id;
      const kept = clean.modules.some(module => module.lessons.some(item => item.id === previous?.activeLesson));
      const record = { ...clean, created: previous?.created || Date.now(), progress: previous?.progress || {},
        materials: previous?.materials || [], timetable: previous?.timetable || null, activeLesson: kept ? previous.activeLesson : first,
        gatewayOutline: previous?.gatewayOutline, gatewayModules: previous?.gatewayModules, gatewayEvidence: previous?.gatewayEvidence };
      if (existing < 0) data.courses.push(record); else data.courses[existing] = record;
      data.activeCourse = clean.id;
      if (!data.threads.some(item => item.id === data.activeThread && item.courseId === clean.id)) {
        data.activeThread = data.threads.filter(item => item.courseId === clean.id && !item.archived)
          .sort((a, b) => b.updated - a.updated)[0]?.id || null;
      }
    }),
    'gateway-approve-module': input => update(data => {
      const previous = input.courseId ? course(input.courseId, data) : null;
      if (!previous && data.courses.length >= 24) throw Error('Remove a course before adding another.');
      const approved = approveModule(input, previous);
      if (previous) data.courses[data.courses.indexOf(previous)] = approved;
      else data.courses.push(approved);
      data.activeCourse = approved.id;
      data.activeThread = data.threads.find(row => row.courseId === approved.id && !row.archived)?.id || null;
    }),
    'gateway-open-source': input => {
      const selected = course(input.courseId);
      const current = lesson(selected, input.lessonId);
      const found = selected.gatewayEvidence?.[current.id]?.find(row => row.id === input.sourceId);
      if (!found) throw Error('That source is unavailable in this lesson.');
      return shell.openExternal(found.url).then(() => true);
    },
    'plan-accept': input => update(data => {
      const selected = course(input.courseId, data), available = integer(input.minutes, 5, 120);
      selected.minutes = available;
      selected.timetable = { accepted: Date.now(), days: studyPlan(selected, selected.progress) };
    }),
    'course-delete': input => update(data => {
      course(input.courseId, data);
      if (pending) throw Error('Stop the reply before deleting a course.');
      data.courses = data.courses.filter(row => row.id !== input.courseId);
      data.threads = data.threads.filter(row => row.courseId !== input.courseId);
      if (data.activeCourse === input.courseId) data.activeCourse = data.courses[0]?.id || null;
      if (!data.threads.some(row => row.id === data.activeThread)) data.activeThread = null;
    }, true),
    navigate: input => update(data => {
      const selected = course(input.courseId, data);
      if (input.lessonId) selected.activeLesson = lesson(selected, input.lessonId).id;
      if (data.activeCourse !== selected.id) data.activeThread = data.threads.filter(item => item.courseId === selected.id && !item.archived)
        .sort((a, b) => b.updated - a.updated)[0]?.id || null;
      data.activeCourse = selected.id;
      if (studySession && (studySession.courseId !== selected.id || studySession.lessonId !== selected.activeLesson)) studySession = null;
    }),
    'study-timing': async input => {
      const profile = requireActive();
      const selected = course(input.courseId), current = lesson(selected, input.lessonId);
      if (!['start', 'heartbeat', 'stop'].includes(input.event)) throw Error('Unknown timing event.');
      if (selected.id !== profile.state.activeCourse || current.id !== selected.activeLesson) throw Error('Open this lesson before recording study time.');
      const now = performance.now();
      const enabled = win.isFocused() && win.isVisible();
      const previous = studySession;
      studySession = enabled && input.event !== 'stop' ? { courseId: selected.id, lessonId: current.id, now } : null;
      if (!enabled || input.event === 'start' || previous?.courseId !== selected.id || previous.lessonId !== current.id) return state();
      const age = now - previous.now;
      // Discard missing heartbeats after idle/sleep rather than crediting the entire gap.
      const elapsed = age >= 1000 && age <= 35000 ? Math.floor(age / 1000) : 0;
      if (!elapsed) return state();
      return update(data => {
        const saved = course(selected.id, data).progress[current.id] ||= { attempts: [] };
        saved.studySeconds = Math.min(100 * 3600, (saved.studySeconds || 0) + elapsed);
      });
    },
    progress: input => update(data => {
      const selected = course(input.courseId, data), current = lesson(selected, input.lessonId);
      const record = selected.progress[current.id] ||= { attempts: [] };
      if (input.field === 'complete') {
        record.complete = input.value === true;
        if (record.complete) {
          record.reviewAt = reviewDue(record, Date.now());
        } else delete record.reviewAt;
      } else if (input.field === 'answer') {
        if (!current.quiz) throw Error('This lesson has no graded quiz.');
        const choice = integer(input.value, 0, current.quiz.choices.length - 1);
        record.attempts = [...record.attempts.slice(-39), { choice, correct: choice === current.quiz.correct, at: Date.now() }];
        if (record.complete) record.reviewAt = reviewDue(record, Date.now());
      } else if (input.field === 'note') record.note = text(input.value, 12000);
      else if (input.field === 'scroll') record.scroll = integer(input.value, 0, 100000);
      else if (input.field === 'difficulty' && ['Easy', 'About right', 'Hard'].includes(input.value)) record.difficulty = input.value;
      else if (input.field === 'timing-feedback' && ['more-time', 'less-time', 'about-right'].includes(input.value)) record.timingFeedback = input.value;
      else throw Error('Unknown lesson action.');
    }, input.field === 'note' && !input.value),
    material: async input => {
      const selected = course(input.courseId);
      if (selected.materials.length >= 15) throw Error('This course can hold up to 15 material excerpts.');
      const material = await pickMaterial('Choose study material');
      if (!material) return state();
      return update(data => course(input.courseId, data).materials.push({ ...material, id: randomUUID(), at: Date.now() }));
    },
    'material-remove': input => update(data => {
      const selected = course(input.courseId, data);
      selected.materials = selected.materials.filter(item => item.id !== input.id);
    }, true),
    source: input => {
      requireActive();
      if (!Object.hasOwn(sources, input.id)) throw Error('Unknown source.');
      return shell.openExternal(sources[input.id].url).then(() => true);
    },
    search: input => {
      requireActive();
      const query = text(input.query, 150, true).toLowerCase();
      return Object.entries(sources).filter(([, item]) =>
        query.split(/\s+/).some(word => word.length > 2 && (item.title + ' ' + item.locator + ' ' + item.publisher).toLowerCase().includes(word)));
    },
    'web-search': async input => {
      requireActive();
      if (input.confirm !== true) throw Error('Review the web search first.');
      const query = text(input.query, 150, true);
      assertShareable(query);
      if (Date.now() - lastSearch < 5000) throw Error('Wait a few seconds before another web search.');
      lastSearch = Date.now();
      let found;
      try { found = await searchWeb(query); }
      catch { throw Error('Educational web search is unavailable. Try the verified reference library.'); }
      if (!Array.isArray(found.results)) throw Error('Educational web search is unavailable. Try the verified reference library.');
      const results = [];
      discoveries = new Map();
      const terms = query.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || [];
      for (const row of found.results) {
        let url;
        try { url = new URL(row.url); } catch { continue; }
        const host = url.hostname;
        const allowed = /(^|\.)(nptel\.ac\.in|swayam\.gov\.in|openstax\.org|python\.org|w3\.org|developer\.mozilla\.org)$/.test(host)
          || /\.(edu|ac\.uk|ac\.in)$/.test(host);
        const relevant = terms.some(term => (row.title + ' ' + row.snippet).toLowerCase().includes(term));
        if (!allowed || !relevant || url.protocol !== 'https:' || url.username || url.password || url.port) continue;
        const id = randomUUID();
        discoveries.set(id, url.href);
        results.push({ id, title: text(row.title, 200, true), publisher: host, availability: 'Search result · content not verified' });
      }
      return results;
    },
    'web-source': input => {
      requireActive();
      const url = discoveries.get(input.id);
      if (!url) throw Error('Run the educational web search again.');
      return shell.openExternal(url).then(() => true);
    },
    'thread-new': input => update(data => {
      if (pending) throw Error('Stop the current reply first.');
      if (data.threads.length >= 60) throw Error('Delete older chats before starting a new one.');
      const selected = input.courseId ? course(input.courseId, data) : null, at = Date.now();
      const row = { id: randomUUID(), title: 'New chat', courseId: selected?.id || null,
        lessonId: input.lessonId && selected ? lesson(selected, input.lessonId).id : null, turns: [], created: at, updated: at, archived: false };
      data.threads.unshift(row);
      data.activeThread = row.id;
    }),
    'thread-open': input => update(data => { data.activeThread = thread(input.id, data).id; }),
    'thread-edit': input => update(data => {
      const row = thread(input.id, data);
      if (input.title !== undefined) row.title = text(input.title, 80, true);
      if (typeof input.archived === 'boolean') row.archived = input.archived;
    }),
    'thread-delete': input => update(data => {
      if (pending?.threadId === input.id) throw Error('Stop the reply before deleting its chat.');
      thread(input.id, data);
      data.threads = data.threads.filter(row => row.id !== input.id);
      if (data.activeThread === input.id) data.activeThread = null;
    }, true),
    'thread-export': async input => {
      const row = thread(input.id);
      const result = await dialog.showSaveDialog(win, { title: 'Export this chat', defaultPath: 'StudyPilot chat.txt', filters: [{ name: 'Text', extensions: ['txt'] }] });
      if (result.canceled) return false;
      const transcript = row.turns.map(turn => (turn.role === 'user' ? 'You: ' : 'Pip: ') + turn.text).join('\n\n');
      await fs.writeFile(result.filePath, row.title + '\n\n' + transcript, { mode: 0o600 });
      return true;
    },
    settings: input => update(data => {
      if (['light', 'dark', 'system'].includes(input.theme)) data.theme = input.theme;
      if (typeof input.online === 'boolean') data.online = input.online;
      if ([0, 7, 30, 90].includes(input.retention)) data.retention = input.retention;
      if (input.panes) data.panes = { index: integer(input.panes.index, 12, 24), assistant: integer(input.panes.assistant, 25, 38) };
      if (!input.pip) return;
      for (const key of ['visible', 'pin', 'motion']) if (typeof input.pip[key] === 'boolean') data.pip[key] = input.pip[key];
      for (const [key, values] of Object.entries({ size: ['small', 'normal'], hat: ['none', 'cap', 'grad', 'beanie'], glasses: ['none', 'round', 'square', 'sun'] })) {
        if (values.includes(input.pip[key])) data.pip[key] = input.pip[key];
      }
    }),
    'chat-prepare': input => {
      const { row, current, question, selection } = messageContext(input);
      if (state().online !== true || !hostedAvailable()) throw Error('Online help is unavailable. Switch to lesson help in Settings.');
      const message = reviewedText(question, row, current, selection);
      ticket = { profile: active, id: randomUUID(), expires: Date.now() + 120000, threadId: row.id, question,
        sourceIds: current?.sources || [], contextLabel: selection ? 'Selected passage' : current?.title, message };
      return { ticket: ticket.id, message };
    },
  };
  async function pickMaterial(title) {
    const result = await dialog.showOpenDialog(win, { title, properties: ['openFile'],
      filters: [{ name: 'Course material', extensions: ['txt', 'md', 'pdf', 'docx'] }] });
    return result.canceled ? null : readMaterial(result.filePaths[0]);
  }
  async function gatewaySession(input) {
    const profile = requireActive();
    if (input?.token === null) { gatewayPending?.abort(); cloudToken = null; return { authenticated: false }; }
    if (!gatewayUrl) throw Error('The inference gateway is unavailable. Keep studying in offline profile mode.');
    if (typeof input?.token !== 'string' || !/^[A-Za-z0-9_.-]{20,4800}$/.test(input.token)) throw Error('Provide a hosted identity token.');
    if (gatewayPending) throw Error('Stop or finish the current gateway request first.');
    cloudToken = null;
    const controller = new AbortController();
    gatewayPending = controller;
    try {
      const envelope = { version: 1, requestId: randomUUID(), type: 'identity', publicOnly: true, input: {} };
      const result = await gatewayRequest(gatewayUrl, envelope, { token: input.token, signal: controller.signal, emit() {} });
      if (active !== profile || controller.signal.aborted || result.type !== 'complete') {
        throw Error(result.data.message || 'Hosted identity could not be verified.');
      }
      cloudToken = input.token;
      return { authenticated: true };
    } finally { if (gatewayPending === controller) gatewayPending = null; }
  }
  handle('student', (name, data = {}) => {
    if (name === 'gateway-session') return gatewaySession(data);
    return serial(() => {
      if (!Object.hasOwn(actions, name) || !data || typeof data !== 'object') throw Error('Unknown study action.');
      return actions[name](data);
    });
  });
  handle('student-chat', async input => {
    const { profile, request, controller, online } = await serial(() => {
      const profile = requireActive();
      if (pending) throw Error('Wait for the current reply or stop it first.');
      const online = input.ticket !== undefined;
      let request;
      if (online) {
        if (input.publicOnly !== true || typeof input.ticket !== 'string' || ticket?.id !== input.ticket || ticket.profile !== profile
            || ticket.expires < Date.now() || profile.state.online !== true) throw Error('Review the request again.');
        request = ticket;
        ticket = null;
        if (Date.now() - lastCloud < 8000) throw Error('Wait a few seconds before another online request.');
        lastCloud = Date.now();
        thread(request.threadId);
      } else {
        const { row, current, question, selection } = messageContext(input);
        request = { threadId: row.id, question, selection, current, sourceIds: current?.sources || [],
          contextLabel: selection ? 'Selected passage' : current?.title };
      }
      const controller = new AbortController();
      pending = { controller, threadId: request.threadId };
      return { profile, request, controller, online };
    });
    try {
      const answer = online ? await hostedReply(request.message, { signal: controller.signal, onText: chunk => {
        if (active === profile && !win.isDestroyed()) win.webContents.send('studypilot:student-chunk', chunk);
      } }) : lessonReply(request.question, request.current, request.selection);
      return await saveTurns(profile, request.threadId, request.question, answer, online ? 'Online study demo' : 'Lesson help', online ? [] : request.sourceIds, request.contextLabel);
    } finally { if (pending?.controller === controller) pending = null; }
  });
  handle('student-stop', () => { requireActive(); pending?.controller.abort(); return true; });
  handle('gateway-request', async input => {
    const profile = requireActive();
    if (!gatewayUrl || !cloudToken) throw Error('Sign in to use online inference.');
    if (gatewayPending) throw Error('Stop or finish the current gateway request first.');
    const controller = new AbortController();
    gatewayPending = controller;
    try {
      return await gatewayRequest(gatewayUrl, input, { token: cloudToken, signal: controller.signal, emit: event => {
        if (active === profile && !win.isDestroyed()) win.webContents.send('studypilot:gateway-event', event);
      } });
    } finally { if (gatewayPending === controller) gatewayPending = null; }
  });
  handle('gateway-stop', () => { requireActive(); gatewayPending?.abort(); return true; });
}
module.exports = { registerStudent };
