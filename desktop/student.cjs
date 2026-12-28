'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { applyAssessment, gradeAssessment, isAssessmentAttempt, questionId, transferAssessment } = require('../webchat/src/assessment.js');
const { Profiles } = require('./profiles.cjs');
const calendar = require('./calendar.cjs');
const { buildDraft, cleanCourse, studyPlanDetails, sources, text, integer } = require('./learning.cjs');
const { coursePlanSummary } = require('../webchat/src/semester.js');
const { hostedAvailable, hostedReply, reviewedText, lessonReply } = require('./conversation.cjs');
const { assertShareable } = require('./privacy.cjs');
const { approveModule, normalizeOutline, reviewedUrls } = require('./curriculum-approval.cjs');
const { reviewDue } = require('./adaptive.cjs');
const { gatewayRequest, probeGateway } = require('./gateway-client.cjs');
const { onlineServices, isDevelopmentToken } = require('./online-services.cjs');
const { createHostedAuth } = require('./hosted-session.cjs');
const academicStore = require('./academic.cjs');
const { documentEvidence } = require('../webchat/src/retrieval.js');
const desktopRelease = require('../webchat/server/desktop-release.cjs');
const DAY = 86400000;

function registerStudent({ handle, app, win, dialog, shell, readMaterial, searchWeb, buildInfo = {} }) {
  const profiles = new Profiles(path.join(app.getPath('userData'), 'student-profiles'));
  let active, queue = Promise.resolve(), ticket, pending, lastAttempt = 0, lastCloud = 0;
  let discoveries = new Map(), lastSearch = 0, studySession = null, cloudToken = null, gatewayPending = null;
  const packaged = app.isPackaged === true;
  const { gatewayUrl, authUrl, authOrigin } = onlineServices(packaged);
  const sharedDemoAvailable = () => !packaged && hostedAvailable();
  let hostedAuth = null, policyTicket = null, activity = null, gatewayThreadId = null;
  let noticeTicket = null;
  let pendingHosted = null;
  try { hostedAuth = createHostedAuth(authUrl, authOrigin); } catch {}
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
  function pendingDraft(data, draftId) {
    if (!data.gatewayDraft || data.gatewayDraft.id !== draftId) throw Error('This saved outline changed. Open the Planner again.');
    return data.gatewayDraft;
  }
  function previewCoursePlan(data,selected,minutes=selected.minutes){
    const now=new Date();
    const plan=studyPlanDetails({...selected,minutes},selected.progress||{},+now,calendar.previewConstraints(data,selected,now));
    return {...plan, summary:plan.feasibility?coursePlanSummary(plan.feasibility):''};
  }
  async function update(change, purge = false) {
    const profile = requireActive(), next = structuredClone(profile.state);
    await change(next);
    await profiles.write(profile.id, next, purge);
    profile.state = next;
    return next;
  }
  async function activate(profile, linkHosted = false) {
    active = profile;
    try {
      if (linkHosted) {
        if (!pendingHosted || pendingHosted.expires <= Date.now()) throw Error('Hosted sign-in expired. Sign in again.');
        if (profile.state.hostedAccount && profile.state.hostedAccount !== pendingHosted.accountId) {
          throw Error('This profile is linked to a different StudyPilot account.');
        }
        if (!profile.state.hostedAccount) await update(data => { data.hostedAccount = pendingHosted.accountId; });
        cloudToken = pendingHosted.token; pendingHosted = null;
      } else if (pendingHosted) {
        pendingHosted = null;
        hostedAuth?.clear();
      }
      const needsProgressMigration=profile.state.courses.some(course=>course.modules.some(module=>module.lessons.some(lesson=>{
        const progress=course.progress[lesson.id];
        return progress?.complete && (!lesson.quiz || (progress.earnedCompletion !== true && !progress.attempts?.some(attempt=>attempt.correct===true)));
      })));
      if (needsProgressMigration) await update(data=>{
        for(const course of data.courses) for(const lesson of course.modules.flatMap(module=>module.lessons)) {
          const progress=course.progress[lesson.id];
          if(progress?.complete && (!lesson.quiz || (progress.earnedCompletion !== true && !progress.attempts?.some(attempt=>attempt.correct===true)))) {
            progress.manualComplete=true;
            progress.legacyManualCompletion=true;
            progress.complete=false;
            delete progress.earnedCompletion;
            delete progress.reviewAt;
          }
        }
      });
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
  async function saveTurns(profile, id, question, answer, origin, sourceIds, contextLabel, references) {
    return serial(async () => {
      if (active !== profile) return null;
      return update(data => {
        const row = thread(id, data), at = Date.now();
        if (!row.turns.length && row.title === 'New chat') row.title = question.slice(0, 62);
        row.turns.push({ role: 'user', text: question, at, contextLabel, publicOnly: !!references },
          { role: 'assistant', text: answer, at, origin, sources: sourceIds, references, publicOnly: !!references });
        row.updated = at;
      });
    });
  }
  const actions = {
    profiles: () => profiles.list(),
    'entry-auth-status': () => ({ available: !!hostedAuth }),
    'build-info': () => ({ version: buildInfo.version, source: buildInfo.source || null, tag: buildInfo.tag || null }),
    create: async input => {
      if (active) throw Error('Lock the current profile first.');
      if (input.linkHosted && (!pendingHosted || pendingHosted.expires <= Date.now())) throw Error('Hosted sign-in expired. Sign in again.');
      return activate(await profiles.create(input.name, input.passphrase), input.linkHosted === true);
    },
    unlock: async input => {
      if (active) throw Error('Lock the current profile first.');
      if (Date.now() - lastAttempt < 750) throw Error('Wait a moment before trying again.');
      lastAttempt = Date.now();
      const profile = (await profiles.list()).find(item => item.id === input.id);
      if (!profile) throw Error('Unknown local profile.');
      return activate({ ...profile, state: await profiles.unlock(profile.id, input.passphrase) }, input.linkHosted === true);
    },
    lock: () => {
      pending?.controller.abort(); gatewayPending?.abort(); cloudToken = null; pendingHosted = null; hostedAuth?.clear(); ticket = null; studySession = null;
      activity = policyTicket = noticeTicket = null;
      if (active) profiles.lock(active.id);
      active = null; discoveries.clear(); return true;
    },
    status: () => { requireActive(); return { sources, hosted: sharedDemoAvailable(), gatewayAvailable: !!gatewayUrl,
      hostedEmailAvailable: !!hostedAuth, gatewayAuthenticated: !!cloudToken }; },
    'learner-save': input => update(data => academicStore.saveLearner(data, input)),
    'semester-save': input => update(data => academicStore.saveSemester(data, input)),
    'semester-archive': input => update(data => {
      academicStore.semester(data, input.id).archived = input.archived === true;
      calendar.invalidate(data,true);
    }),
    'timetable-pick': async () => {
      requireActive();
      return pickMaterial('Choose your timetable', ['csv', 'ics', 'xlsx', 'pdf']);
    },
    'timetable-preview': input => {
      requireActive();
      return academicStore.timetablePreview(input.text, input.name);
    },
    'timetable-approve': input => update(data => { calendar.invalidate(data,true); academicStore.approveTimetable(academicStore.semester(data, input.id), input); }),
    'timetable-restore': input => update(data => {
      const term = academicStore.semester(data, input.id), version = term.versions.find(row => row.id === input.versionId);
      if (!version) throw Error('Timetable revision unavailable.');
      calendar.invalidate(data,true);
      academicStore.approveTimetable(term, { approve: true, rows: version.entries, acceptConflicts: input.acceptConflicts === true });
    }),
    'semester-deadline': input => update(data => {
      const term = academicStore.semester(data, input.id), list = term.deadlines;
      if (list.length >= 200 || !['Exam', 'Assignment', 'Holiday'].includes(input.kind) ||
        typeof input.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(input.date)) throw Error('Enter a supported item and date.');
      const date = new Date(input.date + 'T00:00:00Z');
      if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== input.date) throw Error('Enter a valid calendar date.');
      const associated = input.subjectId ? academicStore.subject(term, input.subjectId).id : null;
      calendar.invalidate(data,true);
      list.push({ id: randomUUID(), title: text(input.title, 150, true), date: input.date, kind: input.kind, subjectId: associated });
    }),
    'semester-deadline-delete': input => update(data => {
      const term = academicStore.semester(data, input.id);
      calendar.invalidate(data,true);
      term.deadlines = term.deadlines.filter(row => row.id !== input.deadlineId);
    }, true),
    'exam-notice-preview': async input => {
      const profile = requireActive();
      academicStore.subject(academicStore.semester(profile.state, input.id), input.subjectId);
      noticeTicket = null;
      const material = await pickMaterial('Choose an exam notice');
      if (!material) return null;
      if (active !== profile) throw Error('The local profile changed. Open the notice again.');
      const preview = academicStore.examNoticePreview(academicStore.semester(profile.state, input.id), input.subjectId, material);
      noticeTicket = { key: randomUUID(), profile, semesterId: input.id, preview, expires:Date.now()+300000 };
      return { ...preview, key:noticeTicket.key };
    },
    'exam-notice-approve': input => update(data => {
      if (noticeTicket?.key !== input.key || noticeTicket.profile !== active || Date.now() >= noticeTicket.expires) {
        throw Error('The notice review expired. Open the document again.');
      }
      const term = academicStore.semester(data, noticeTicket.semesterId);
      if (academicStore.approveExamNotice(term, noticeTicket.preview, input)) calendar.invalidate(data,true);
      noticeTicket = null;
    }),
    'policy-preview': async input => {
      academicStore.subject(academicStore.semester(state(), input.semesterId), input.subjectId);
      const original = await pickMaterial('Choose a subject policy or syllabus');
      if (!original) return null;
      const preview = academicStore.policyPreview(original.text, original.name);
      policyTicket = { id: randomUUID(), semesterId: input.semesterId, subjectId: input.subjectId, preview };
      return { ...preview, key: policyTicket.id, truncated: original.truncated };
    },
    'policy-approve': input => update(data => {
      if (!policyTicket || input.key !== policyTicket.id || input.approve !== true) throw Error('Review the selected policy first.');
      academicStore.approvePolicy(academicStore.subject(academicStore.semester(data, policyTicket.semesterId), policyTicket.subjectId),
        policyTicket.preview, input.edits);
      policyTicket = null;
    }),
    'textbook-link': async input => {
      const book = academicStore.subject(academicStore.semester(state(), input.semesterId), input.subjectId).books.find(row => row.id === input.bookId);
      if (!book) throw Error('Textbook unavailable.');
      const material = await pickMaterial('Choose an authorized reference copy');
      if (!material) return state();
      return update(data => {
        const selected = academicStore.subject(academicStore.semester(data, input.semesterId), input.subjectId).books.find(row => row.id === input.bookId);
        selected.reference = { name: material.name, text: material.text, truncated: material.truncated };
      });
    },
    'textbook-edit': input => update(data => {
      const record = academicStore.subject(academicStore.semester(data, input.semesterId), input.subjectId);
      const book = input.bookId ? record.books.find(row => row.id === input.bookId) : null;
      if (input.bookId && !book) throw Error('Textbook unavailable.');
      const patch = Object.fromEntries(['title', 'authors', 'edition', 'publisher', 'year', 'isbn', 'notes', 'pages', 'mapping', 'bookmark']
        .map(key => [key, text(input[key] || '', 250, key === 'title')]));
      if (patch.isbn && !/^(?:97[89])?\d{9}[\dX]$/i.test(patch.isbn.replace(/[- ]/g, ''))) throw Error('Check the ISBN format.');
      for (const key of ['officialUrl', 'openUrl']) {
        patch[key] = text(input[key] || '', 300);
        if (patch[key]) {
          const url = new URL(patch[key]);
          if (url.protocol !== 'https:' || url.username || url.password) throw Error('Use an HTTPS bibliographic link.');
        }
      }
      patch.classification = input.classification === 'supplementary' ? 'supplementary' : 'primary';
      patch.progress = integer(input.progress || 0, 0, 100);
      if (book) Object.assign(book, patch);
      else {
        if (record.books.length >= 80 || record.books.some(row => row.title.toLowerCase() === patch.title.toLowerCase())) throw Error('A reference with this title already exists or this library is full.');
        record.books.push({ ...patch, id: randomUUID() });
      }
    }),
    'textbook-unlink': input => update(data => {
      const book = academicStore.subject(academicStore.semester(data, input.semesterId), input.subjectId).books.find(row => row.id === input.bookId);
      if (!book) throw Error('Textbook unavailable.');
      delete book.reference;
    }, true),
    'academic-search': input => academicStore.searchAcademic(state(), input.query),
    'memory-save': input => update(data => {
      const list = academicStore.academic(data).memories, row = input.id && list.find(item => item.id === input.id);
      if (input.id && !row) throw Error('Memory unavailable.');
      if (!row && list.length >= 80) throw Error('Delete an older memory first.');
      const entry = { title: text(input.title, 100, true), value: text(input.value, 2000, true), enabled: input.enabled !== false };
      if (row) Object.assign(row, entry);
      else list.push({ ...entry, id: randomUUID(), kind: 'explicit' });
    }),
    'memory-remove': input => update(data => {
      const store = academicStore.academic(data); store.memories = store.memories.filter(row => row.id !== input.id);
    }, true),
    'memory-toggle': input => update(data => { academicStore.academic(data).disabledMemory = input.disabled === true; }),
    'memory-export': async () => {
      const store = academicStore.academic(state());
      const result = await dialog.showSaveDialog(win, { title: 'Export learner-approved memory as readable JSON', defaultPath: 'StudyPilot memory.json' });
      if (result.canceled) return false;
      await fs.writeFile(result.filePath, JSON.stringify({ version: store.version, memories: store.memories }, null, 2), { mode: 0o600 });
      return true;
    },
    'semester-plan': input => {
      const current = state();
      return academicStore.studyWeek(academicStore.semester(current, input.id), current.courses, integer(input.minutes, 5, 120), new Date(), input.window);
    },
    'focus-start': input => {
      requireActive();
      if (activity) throw Error('End the current focus interval first.');
      activity = { at: performance.now(), accumulated: 0, ticking: win.isFocused() && win.isVisible() };
      return true;
    },
    'focus-tick': input => {
      requireActive();
      if (!activity) return 0;
      const now = performance.now(), delta = now - activity.at;
      if (activity.ticking && delta <= 4000 && input.active === true && win.isFocused() && win.isVisible()) activity.accumulated += delta;
      activity.at = now; activity.ticking = input.active === true && win.isFocused() && win.isVisible();
      return Math.floor(activity.accumulated / 1000);
    },
    'session-save': input => update(data => {
      const store = academicStore.academic(data);
      if (!['focus', 'one-time', 'revision', 'exam'].includes(input.mode)) throw Error('Unknown session mode.');
      const old = input.id ? store.sessions.find(row => row.id === input.id) : null;
      if (input.id && !old) throw Error('Session unavailable.');
      const record = { title: text(input.title, 120, true), mode: input.mode, minutes: integer(input.minutes, 1, 180),
        notes: text(input.notes || '', 4000), updated: Date.now(), complete: input.complete === true,
        seconds: input.mode === 'focus' ? Math.floor((activity?.accumulated || 0) / 1000) : 0 };
      if (old) Object.assign(old, record);
      else {
        if (store.sessions.length >= 120) throw Error('Delete an older session before saving this one.');
        store.sessions.unshift({ ...record, id: randomUUID() });
      }
      if (input.mode === 'focus') activity = null;
    }),
    'session-delete': input => update(data => {
      const store = academicStore.academic(data); store.sessions = store.sessions.filter(row => row.id !== input.id);
    }, true),
    draft: input => { requireActive(); return buildDraft(input); },
    'plan-draft': input => {
      const data=state(),draft=cleanCourse(input),saved=data.courses.find(item=>item.id===draft.id);
      return previewCoursePlan(data,{...saved,...draft,academicSubject:input.academicSubject||saved?.academicSubject});
    },
    'pick-syllabus': async () => {
      requireActive();
      return pickMaterial('Choose syllabus or course notes');
    },
    plan: input => {
      const selected = course(input.courseId);
      return previewCoursePlan(state(),selected,input.minutes===undefined?selected.minutes:integer(input.minutes,5,120));
    },
    'course-save': input => update(data => {
      calendar.invalidate(data,true);
      const clean = cleanCourse(input);
      const existing = data.courses.findIndex(item => item.id === clean.id);
      if (existing < 0 && data.courses.length >= 24) throw Error('Export or remove a course before adding another.');
      const previous = data.courses[existing], first = clean.modules[0].lessons[0].id;
      const oldLessons = new Map(previous?.modules.flatMap(module => module.lessons).map(item => [item.id, item.body]) || []);
      if (clean.modules.some(module => module.lessons.some(item => item.body !== oldLessons.get(item.id) &&
        (item.body.trim().length < 120 || item.body.trim() === item.title.trim())))) {
        throw Error('This outline needs lesson content. Add an explanation and a worked example to each new lesson before approving it.');
      }
      const kept = clean.modules.some(module => module.lessons.some(item => item.id === previous?.activeLesson));
      const record = { ...clean, created: previous?.created || Date.now(), progress: previous?.progress || {},
        materials: previous?.materials || [], timetable: previous?.timetable || null, studyWindows: previous?.studyWindows, activeLesson: kept ? previous.activeLesson : first,
        gatewayOutline: previous?.gatewayOutline, gatewayModules: previous?.gatewayModules, gatewayEvidence: previous?.gatewayEvidence,
        gatewayIntent: previous?.gatewayIntent, gatewaySourceUrls: previous?.gatewaySourceUrls, academicSubject: previous?.academicSubject };
      const previousLessons = new Map(previous?.modules.flatMap(module => module.lessons).map(row => [row.id,row]) || []);
      for (const row of clean.modules.flatMap(module=>module.lessons)) {
        const old=previousLessons.get(row.id);
        const progress=record.progress[row.id];
        if (old?.quiz && progress && (!row.quiz || questionId(old.quiz)!==questionId(row.quiz))) {
          for (const key of ['checkpointAttempt','checkpointFeedback','latestAssessment','independentAt','delayedRetentionAt','earnedCompletion','needsReview','reviewAt']) delete progress[key];
          progress.attempts=[];
          progress.wrong=0;
          progress.complete=false;
        }
      }
      if (input.academicSubject) {
        const { semesterId, subjectId } = input.academicSubject;
        academicStore.subject(academicStore.semester(data, semesterId), subjectId);
        record.academicSubject = { semesterId, subjectId };
      }
      if (existing < 0) data.courses.push(record); else data.courses[existing] = record;
      data.activeCourse = clean.id;
      if (!data.threads.some(item => item.id === data.activeThread && item.courseId === clean.id)) {
        data.activeThread = data.threads.filter(item => item.courseId === clean.id && !item.archived)
          .sort((a, b) => b.updated - a.updated)[0]?.id || null;
      }
    }),
    'gateway-draft-create': input => update(data => {
      if (data.gatewayDraft) throw Error('Resume or discard the saved hosted draft before starting another.');
      if (input.approve !== true || !['beginner', 'intermediate', 'review'].includes(input.fields?.level)) {
        throw Error('Review the public outline request first.');
      }
      const draft = {
        id: randomUUID(), fields: { topic: text(input.fields.topic, 180, true), level: input.fields.level },
        sources: reviewedUrls(input.sourceUrls ?? []), minutes: integer(input.minutes, 5, 120),
      };
      if (input.academicSubject) {
        const { semesterId, subjectId } = input.academicSubject;
        academicStore.subject(academicStore.semester(data, semesterId), subjectId);
        draft.academicSubject = { semesterId, subjectId };
      }
      data.gatewayDraft = draft;
    }),
    'gateway-draft-save-outline': input => update(data => {
      const draft = pendingDraft(data, input.draftId);
      if (draft.outline) throw Error('The outline is already saved.');
      draft.outline = normalizeOutline(input.outline);
      draft.sources = reviewedUrls(input.sources);
    }),
    'gateway-draft-approve': input => update(data => {
      const draft = pendingDraft(data, input.draftId);
      if (input.approve !== true || !draft.outline) throw Error('Review the saved outline before generating lessons.');
      draft.approved = true;
    }),
    'gateway-draft-discard': input => update(data => {
      pendingDraft(data, input.draftId);
      delete data.gatewayDraft;
    }, true),
    'gateway-approve-module': input => update(data => {
      const previous = input.courseId ? course(input.courseId, data) : null;
      if (input.draftId) {
        const draft = pendingDraft(data, input.draftId);
        if (previous || !draft.approved || draft.outline.modules[0].id !== input.module?.moduleId) {
          throw Error('Review the first module in the saved outline.');
        }
        input = { ...input, outline: draft.outline, minutes: draft.minutes, ...draft.fields,
          academicSubject: draft.academicSubject, reviewedSourceUrls: draft.sources };
      }
      if (!previous && data.courses.length >= 24) throw Error('Remove a course before adding another.');
      const approved = approveModule(input, previous);
      if (input.academicSubject) {
        const { semesterId, subjectId } = input.academicSubject;
        academicStore.subject(academicStore.semester(data, semesterId), subjectId);
        approved.academicSubject = { semesterId, subjectId };
      }
      if (previous) data.courses[data.courses.indexOf(previous)] = approved;
      else data.courses.push(approved);
      if (input.draftId) delete data.gatewayDraft;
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
    'calendar-commit': input => update(data => {
      calendar.commit(data, course(input.courseId, data), {windows:text(input.windows, 12000, true)});
    }),
    'calendar-choice': input => update(data => calendar.decide(course(input.courseId, data), input.choice)),
    'plan-accept': input => update(data => {
      const selected = course(input.courseId, data), available = integer(input.minutes, 5, 120);
      const plan=previewCoursePlan(data,selected,available);
      if(input.preview && input.preview!==JSON.stringify(plan.days)){
        throw Error('The available study time changed. Reopen and review the new timetable.');
      }
      selected.minutes = available;
      selected.timetable = { accepted: Date.now(), days:plan.days, assumedWindows:plan.feasibility?.assumedWindows };
    }),
    'course-delete': input => update(data => {
      course(input.courseId, data);
      if (pending) throw Error('Stop the reply before deleting a course.');
      calendar.invalidate(data);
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
      record.attempts ||= [];
      if (['reset-assessment','answer','difficulty'].includes(input.field) && selected.timetable?.days.some(day=>day.date)) selected.timetable.invalidated=true;
      if (input.field === 'complete' || input.field === 'read') {
        // A learner's reading marker is independent of a passed assessment.
        record.manualComplete = input.value === true;
        if (!record.manualComplete) delete record.legacyManualCompletion;
      } else if (input.field === 'reset-assessment') {
        record.complete = false;
        record.attempts = [];
        record.wrong = 0;
        for (const key of ['checkpointAttempt','checkpointFeedback','latestAssessment','independentAt','delayedRetentionAt','earnedCompletion','needsReview','reviewAt']) delete record[key];
      } else if (input.field === 'checkpoint-attempt') {
        const attempt=input.value;
        const mode=attempt?.mode==='transfer'?'transfer':'base';
        const quiz=mode==='transfer'?transferAssessment(current):current.quiz;
        if (!isAssessmentAttempt(quiz,attempt) || selected.id!==data.activeCourse || current.id!==selected.activeLesson ||
            (mode==='transfer'&&!record.attempts.length) || record.attempts.some(item=>item.id===attempt.id)) {
          throw Error('Open the current lesson to begin a fresh checkpoint.');
        }
        const previous=record.checkpointAttempt?.id===attempt.id?record.checkpointAttempt:null;
        record.checkpointAttempt={id:attempt.id,questionId:attempt.questionId,order:previous?.order||attempt.order,
          assisted:Boolean(previous?.assisted||attempt.assisted),mode,
          ...(attempt.order.includes(attempt.selected)?{selected:attempt.selected}:{})};
      } else if (input.field === 'answer') {
        const pending=record.checkpointAttempt;
        const quiz=pending?.mode==='transfer'?transferAssessment(current):current.quiz;
        if (!pending || input.value?.id!==pending.id || selected.id!==data.activeCourse || current.id!==selected.activeLesson) {
          throw Error('This checkpoint was already closed. Start a new attempt.');
        }
        const {correct,index}=gradeAssessment(quiz,pending,input.value.selection);
        const attempt={...pending,correct,choice:index,at:Date.now()};
        delete attempt.selected;
        delete record.checkpointAttempt;
        applyAssessment(record,attempt);
        record.attempts=[...record.attempts.slice(-39),attempt];
        if(correct)record.complete=true;
        if(!correct||!attempt.assisted)calendar.checkpoint(selected,current,record);
        if(record.complete)record.reviewAt=reviewDue(record,attempt.at);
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
      calendar.invalidate(data);
      selected.materials = selected.materials.filter(item => item.id !== input.id);
    }, true),
    'material-evidence': input => {
      const selected = course(input.courseId);
      return documentEvidence(text(input.question, 550, true),
        selected.materials.map(({name, text})=>({label:name,text})));
    },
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
      if (pending?.threadId === input.id || gatewayThreadId === input.id) throw Error('Stop the reply before deleting its chat.');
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
      if (state().online !== true || !sharedDemoAvailable()) throw Error('Online help is unavailable. Switch to lesson help in Settings.');
      const message = reviewedText(question, row, current, selection);
      ticket = { profile: active, id: randomUUID(), expires: Date.now() + 120000, threadId: row.id, question,
        sourceIds: current?.sources || [], contextLabel: selection ? 'Selected passage' : current?.title, message };
      return { ticket: ticket.id, message };
    },
  };
  async function pickMaterial(title, extensions = ['txt', 'md', 'pdf', 'docx']) {
    const result = await dialog.showOpenDialog(win, { title, properties: ['openFile'],
      filters: [{ name: 'Course material', extensions }] });
    return result.canceled ? null : readMaterial(result.filePaths[0]);
  }
  let googlePending = null;
  async function signInManaged(input, method, entry = false) {
    const profile = active;
    if (entry && profile) throw Error('Lock your local profile before starting entry sign-in.');
    if (!entry && (!profile || input?.link !== true)) throw Error('Approve linking the unlocked local profile first.');
    if (!hostedAuth) throw Error('Hosted sign-in is unavailable in this build. You can open or create an offline profile.');
    if (gatewayPending) throw Error('Finish or stop the current request first.');
    cloudToken = null; pendingHosted = null; hostedAuth.clear();
    const controller = new AbortController();
    gatewayPending = controller;
    if (method === 'google') googlePending = controller;
    try {
      let token, verificationRequired = false;
      if (method === 'google') {
        token = await hostedAuth.signInGoogle(target => shell.openExternal(target), controller.signal);
      } else if (method === 'signup') {
        const result = await hostedAuth.signUp(input.name, input.email, input.password, controller.signal);
        token = result.token;
        verificationRequired = Boolean(result.verificationRequired);
        if (verificationRequired) return { authenticated: false, verificationRequired: true };
      } else {
        token = await hostedAuth.signIn(input.email, input.password, controller.signal);
      }
      if (typeof token !== 'string' || !/^[A-Za-z0-9_.-]{20,4800}$/.test(token)) throw Error('Neon did not provide a valid hosted session.');
      const accountId = await hostedAuth.accountId(controller.signal);
      await serial(async () => {
        if (active !== profile || controller.signal.aborted) throw Error('Sign-in was cancelled.');
        googlePending = null;
        if (entry) pendingHosted = { accountId, token, expires: Date.now() + 300000 };
        else {
          if (profile.state.hostedAccount && profile.state.hostedAccount !== accountId) throw Error('This local profile belongs to a different hosted account.');
          if (!profile.state.hostedAccount) await update(data => { data.hostedAccount = accountId; });
          cloudToken = token;
        }
      });
      return { authenticated: true };
    } finally {
      if (!cloudToken && !pendingHosted) hostedAuth.clear();
      if (googlePending === controller) googlePending = null;
      if (gatewayPending === controller) gatewayPending = null;
    }
  }
  async function gatewaySession(input) {
    const profile = requireActive();
    if (input?.token === null) {
      gatewayPending?.abort(); cloudToken = null;
      const signedOut = await hostedAuth?.signOut().then(() => true, () => false);
      return { authenticated: false, ...(signedOut === false ? { remoteSignOutConfirmed: false } : {}) };
    }
    if (packaged || !isDevelopmentToken(input?.token, authUrl)) throw Error('Use StudyPilot sign-in or a configured development identity.');
    if (!gatewayUrl) throw Error('The inference gateway is unavailable. Keep studying in offline profile mode.');
    if (gatewayPending) throw Error('Stop or finish the current gateway request first.');
    cloudToken = null;
    hostedAuth?.clear();
    const controller = new AbortController();
    gatewayPending = controller;
    try {
      const { token } = input;
      const envelope = { version: 1, requestId: randomUUID(), type: 'identity', publicOnly: true, input: {} };
      let identity;
      const result = await gatewayRequest(gatewayUrl, envelope, { token, signal: controller.signal, emit(event) {
        if (event.type === 'identity') identity = event.data;
      } });
      if (active !== profile || controller.signal.aborted || result.type !== 'complete') {
        throw Error(result.data.message || 'Hosted identity could not be verified.');
      }
      await serial(async () => {
        if (active !== profile || controller.signal.aborted) throw Error('The local profile was locked.');
        if (identity?.mode === 'hosted' && !/^[a-f0-9]{64}$/.test(identity.accountId || '')) throw Error('Missing hosted account identity.');
        if (profile.state.hostedAccount && profile.state.hostedAccount !== identity?.accountId) throw Error('This local profile belongs to a different hosted account.');
        cloudToken = token;
      });
      return { authenticated: true, mode: identity?.mode };
    } finally {
      if (!cloudToken) hostedAuth?.clear();
      if (gatewayPending === controller) gatewayPending = null;
    }
  }
  handle('student', (name, data = {}) => {
    if (name === 'release-check' || name === 'release-open') {
      requireActive();
      return desktopRelease.latestRelease().then(release => {
        const current = buildInfo.version;
        const newer = release && typeof current === 'string' &&
          (release.version === current.split('-')[0] && current.includes('-') || desktopRelease.isNewer(release.version, current.split('-')[0]));
        if (name === 'release-open') {
          const target = newer ? data.kind === 'checksum' ? release.checksum : release.download : desktopRelease.fallback;
          if (!target) throw Error('This release does not include a checksum link.');
          return shell.openExternal(target);
        }
        return { release, newer: Boolean(newer) };
      });
    }
    if (name === 'gateway-session') return gatewaySession(data);
    if (name === 'gateway-email') return signInManaged(data, 'email');
    if (name === 'gateway-signup') return signInManaged(data, 'signup');
    if (name === 'gateway-google') return signInManaged(data, 'google');
    if (name === 'entry-email') return signInManaged(data, 'email', true);
    if (name === 'entry-signup') return signInManaged(data, 'signup', true);
    if (name === 'entry-google') return signInManaged(data, 'google', true);
    if (name === 'gateway-google-cancel') { googlePending?.abort(); return true; }
    if (name === 'entry-go-offline') {
      if (!active) { gatewayPending?.abort(); pendingHosted = null; hostedAuth?.clear(); }
      return true;
    }
    if (name === 'gateway-check') return probeGateway(gatewayUrl);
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
        if (!sharedDemoAvailable() || input.publicOnly !== true || typeof input.ticket !== 'string' || ticket?.id !== input.ticket || ticket.profile !== profile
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
      return await saveTurns(profile, request.threadId, request.question, answer, online ? 'Online study demo' : 'Offline lesson help',
        online ? [] : request.sourceIds, request.contextLabel);
    } finally { if (pending?.controller === controller) pending = null; }
  });
  handle('student-stop', () => { requireActive(); pending?.controller.abort(); return true; });
  handle('gateway-request', async (input, options) => {
    const profile = requireActive();
    if (!gatewayUrl || !cloudToken) throw Error('Sign in to use online inference.');
    if (gatewayPending) throw Error('Stop or finish the current gateway request first.');
    const controller = new AbortController();
    const transcript = input?.type === 'chat' && options?.threadId
      ? messageContext({ threadId: options.threadId, question: input.input?.question }) : null;
    gatewayThreadId = transcript?.row.id;
    let answer = '';
    const references = [];
    gatewayPending = controller;
    try {
      const send = token => gatewayRequest(gatewayUrl, input, { token, signal: controller.signal, emit: event => {
        if (event.type === 'chat_delta') answer += event.data.text;
        if (event.type === 'source') references.push(event.data);
        if (active === profile && !win.isDestroyed()) win.webContents.send('studypilot:gateway-event', event);
      } });
      let result = await send(cloudToken);
      if (result.data.code === 'unauthorized' && hostedAuth && !controller.signal.aborted) {
        let replacement;
        try { replacement = await hostedAuth.refresh(controller.signal); } catch {}
        if (replacement && active === profile && !controller.signal.aborted) {
          cloudToken = replacement;
          result = await send(replacement);
        }
      }
      if (result.data.code === 'unauthorized') { cloudToken = null; hostedAuth?.clear(); }
      if (transcript && result.type === 'complete' && answer.trim() && !controller.signal.aborted) {
        const cited = references.filter(source => result.data.citations?.includes(source.id));
        const profileState = await saveTurns(profile, transcript.row.id, transcript.question, answer, 'Hosted AI', [],
          input.input.topic, cited.map(({ id, title, url }) => ({ id, title, url })));
        return { ...result, profileState };
      }
      return result;
    } finally {
      if (gatewayPending === controller) { gatewayPending = null; gatewayThreadId = null; }
    }
  });
  handle('gateway-stop', () => { requireActive(); gatewayPending?.abort(); return true; });
}
module.exports = { registerStudent };
