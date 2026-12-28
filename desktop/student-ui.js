'use strict';
import {assessmentChoices, choiceId, isAssessmentAttempt, repeatedWithFeedback, startAssessment, transferAssessment} from './assessment.js';
const $ = id => document.getElementById(id);
const make = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
};
let profile, data, registry = {}, view = 'library', creating = false, working = false;
let gatewayStatus = 'offline', emailAvailable = false, connected = false, offlineHelp = false, gatewayOperation, hostedDraft;
const gatewayLabels = { offline: 'Offline profile', authentication_required: 'Authentication required', unauthorized: 'Authentication required',
  gateway_unavailable: 'Gateway unavailable', provider_unavailable: 'Provider unavailable', inference_unavailable: 'Provider unavailable',
  privacy_route_unavailable: 'Provider unavailable', provider_quota: 'Daily allocation reached',
  global_request_limit: 'Shared allocation reached', learner_request_limit: 'Too many recent requests',
  request_active: 'Previous request finishing', provider_throttled: 'Online study busy', provider_cooldown: 'Online study busy',
  capacity_request_too_large: 'Request needs a smaller topic', rate_limit: 'Online study busy',
  incomplete: 'Incomplete generation', connected: 'AI connected' };
let draft, draftMount, planning, freeChat = false, shelfCollapsed = false;
let passage = '', lessonContext = true, reveal = false, retryInput, stream, scrollTimer, noticeTimer;
let checkpoint = null, checkpointMode = null;
let currentSemester, currentSubject, focus, focusTimer, lastActivity = Date.now();
let historyIndex = -1, historyRestoring = false, navigationHistory = [], readingTimer, reading;
const modulesOpen = new Map(), dark = matchMedia('(prefers-color-scheme: dark)');
let emotionTimer;
const visuals = window.StudyVisuals;
study.onAmbientMotion(active => { document.body.dataset.ambientMotion = active ? 'active' : 'paused'; });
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
  const form = make('form'), submit = button(label, () => {}, 'primary');
  submit.type = 'submit'; submit.onclick = null;
  form.onsubmit = event => { event.preventDefault(); run(async () => { await job(); $('dialog').close(); }); };
  form.append(make('p', detail), submit);
  modal(title, form);
}
function renderGatewayStatus() {
  $('chat-mode').textContent = offlineHelp ? 'Offline lesson help' : gatewayLabels[gatewayStatus] || gatewayLabels.incomplete;
  $('ai-settings').textContent = connected ? 'Connection' : 'Connect AI';
}
function scorePassword(value) {
  if (!value) return { level: 0, label: 'Use 8 or more characters' };
  let score = 0;
  if (value.length >= 8) score++;
  if (value.length >= 12) score++;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score++;
  if (/\d/.test(value) && /[^A-Za-z0-9]/.test(value)) score++;
  else if (/\d/.test(value) || /[^A-Za-z0-9]/.test(value)) score = Math.max(score, value.length >= 8 ? 2 : 1);
  const clamped = Math.min(4, Math.max(1, value.length < 8 ? 1 : score));
  const labels = ['', 'Too short', 'Fair', 'Good', 'Strong'];
  return { level: clamped, label: value.length < 8 ? 'Need 8+ characters' : labels[clamped] };
}
function passwordField(labelText, pwInput) {
  const label = make('label', labelText);
  pwInput.setAttribute('aria-label', labelText);
  const wrap = make('div', undefined, 'auth-pw-wrap');
  const toggle = make('button', 'Show', 'auth-pw-eye');
  toggle.type = 'button';
  toggle.setAttribute('aria-label', 'Reveal input');
  toggle.setAttribute('aria-pressed', 'false');
  toggle.style.width = 'auto';
  toggle.style.paddingInline = '8px';
  toggle.style.fontSize = '12px';
  toggle.onclick = () => {
    const show = pwInput.type === 'password';
    pwInput.type = show ? 'text' : 'password';
    toggle.textContent = show ? 'Hide' : 'Show';
    toggle.setAttribute('aria-pressed', String(show));
    toggle.setAttribute('aria-label', show ? 'Hide input' : 'Reveal input');
  };
  wrap.append(pwInput, toggle);
  label.append(wrap);
  return label;
}
function authMeter() {
  const wrap = make('div', undefined, 'auth-pw-meter');
  wrap.dataset.level = '0';
  const bars = make('div', undefined, 'auth-pw-bars');
  for (let i = 0; i < 4; i++) bars.append(make('span'));
  const text = make('small', 'Use 8 or more characters');
  wrap.append(bars, text);
  return { wrap, update(value) {
    const result = scorePassword(value);
    wrap.dataset.level = String(result.level);
    text.textContent = result.label;
  } };
}
function createHostedTabs(initialMode, onChange) {
  const tabs = make('div', undefined, 'auth-modal-tabs');
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', 'Account mode');
  const signInTab = make('button', 'Sign in');
  const signUpTab = make('button', 'Create account');
  signInTab.type = signUpTab.type = 'button';
  signInTab.setAttribute('role', 'tab');
  signUpTab.setAttribute('role', 'tab');
  const selectMode = mode => {
    signInTab.setAttribute('aria-selected', String(mode === 'signin'));
    signUpTab.setAttribute('aria-selected', String(mode === 'signup'));
    onChange(mode);
  };
  signInTab.onclick = () => selectMode('signin');
  signUpTab.onclick = () => selectMode('signup');
  tabs.append(signInTab, signUpTab);
  selectMode(initialMode);
  return { tabs, selectMode };
}
function connectionDialog(initialMode = 'signin') {
  const children = [make('p', gatewayLabels[gatewayStatus] || gatewayLabels.incomplete),
    make('p', 'Hosted AI accepts reviewed public study text. Your profile, local files and progress stay on this device.', 'muted')];
  if (connected) {
    children.push(button('Sign out of AI', async () => {
      await action('gateway-session', { token: null });
      connected = false; offlineHelp = true; gatewayStatus = await action('gateway-check');
      renderGatewayStatus(); $('dialog').close();
    }));
  } else if (emailAvailable && gatewayStatus !== 'offline') {
    let mode = initialMode;
    const notice = make('p', '', 'auth-modal-info'); notice.hidden = true;
    const form = make('form', undefined, 'auth-modal-form');
    const nameInput = input('', 'text', 100); nameInput.autocomplete = 'name'; nameInput.placeholder = 'Alex Rivera';
    const nameField = field('Full name', nameInput);
    const email = input('', 'email', 254), password = input('', 'password', 128);
    email.required = password.required = true;
    email.autocomplete = 'username'; password.autocomplete = 'current-password';
    const meter = authMeter();
    password.oninput = () => { if (mode === 'signup') meter.update(password.value); };
    const link = make('input'); link.type = 'checkbox'; link.required = true;
    const linkLabel = make('label', '', 'link-check');
    linkLabel.style.display = 'flex'; linkLabel.style.alignItems = 'center'; linkLabel.style.gap = '8px'; linkLabel.style.fontWeight = '450';
    link.style.width = 'auto';
    linkLabel.append(link, ' Link this hosted account to the unlocked local profile');
    const submit = button('Sign in to hosted AI', () => {}, 'primary');
    submit.type = 'submit'; submit.onclick = null;
    const googleBtn = button('Continue with Google', async () => {
      if (!link.checked) { link.reportValidity(); return; }
      const owner = profile, dialog = $('dialog');
      const cancel = () => action('gateway-google-cancel').catch(() => {});
      modal('Continue with Google', make('p', 'Finish signing in in your system browser. StudyPilot will verify the session and link this profile.'),
        button('Cancel Google sign-in', cancel));
      dialog.addEventListener('close', cancel, { once: true });
      try {
        await action('gateway-google', { link: true });
        if (profile !== owner) return;
        connected = true; offlineHelp = false; gatewayStatus = 'connected';
        renderGatewayStatus();
        dialog.removeEventListener('close', cancel);
        dialog.close();
      } catch (error) {
        if (profile !== owner) return;
        if (dialog.open) connectionDialog(mode);
        throw error;
      } finally { dialog.removeEventListener('close', cancel); password.value = ''; }
    }, 'oauth-btn');
    const { tabs } = createHostedTabs(initialMode, next => {
      mode = next;
      const isSignup = next === 'signup';
      nameField.hidden = !isSignup;
      nameInput.required = isSignup;
      meter.wrap.hidden = !isSignup;
      password.minLength = isSignup ? 8 : 0;
      password.autocomplete = isSignup ? 'new-password' : 'current-password';
      submit.textContent = isSignup ? 'Create account & link' : 'Sign in to hosted AI';
      notice.hidden = true;
      if (isSignup) meter.update(password.value);
    });
    const divider = make('div', undefined, 'auth-modal-divider'); divider.append(make('span', 'or'));
    form.append(nameField, field('Hosted email', email), passwordField('Hosted password', password), meter.wrap, linkLabel, submit);
    form.onsubmit = event => {
      event.preventDefault();
      if (submit.disabled) return;
      run(async () => {
        const owner = profile;
        submit.disabled = true;
        notice.hidden = true;
        $('dialog-error').hidden = true;
        try {
          const payload = mode === 'signup'
            ? { name: nameInput.value.trim(), email: email.value.trim(), password: password.value, link: link.checked }
            : { email: email.value.trim(), password: password.value, link: link.checked };
          const result = await action(mode === 'signup' ? 'gateway-signup' : 'gateway-email', payload);
          if (profile !== owner) return;
          if (result?.verificationRequired) {
            notice.textContent = 'Account created. Check your inbox for verification, then sign in.';
            notice.hidden = false;
            return;
          }
          connected = true; offlineHelp = false; gatewayStatus = 'connected';
          renderGatewayStatus(); $('dialog').close();
        } finally { submit.disabled = false; password.value = ''; meter.update(''); }
      });
    };
    children.push(tabs, notice, googleBtn, divider, form);
  }
  children.push(button(offlineHelp ? 'Use hosted AI for the next request' : 'Use offline lesson help', () => {
    offlineHelp = !offlineHelp; renderGatewayStatus(); $('dialog').close(); $('question').focus();
  }));
  modal('Pip connection', ...children);
}
$('ai-settings').onclick = () => run(connectionDialog);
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
let entrySignedIn = false;
function entryStatus(text) {
  $('entry-auth-status').hidden = !text;
  $('entry-auth-status').textContent = text;
  $('entry-link-label').hidden = !entrySignedIn;
  $('entry-link').checked = false;
}
async function entrySignIn(method, fields) {
  const result = await action('entry-auth-status');
  if (!result.available) throw Error('Hosted sign-in is unavailable in this build. Open or create an offline profile.');
  const close = () => action('entry-go-offline').catch(() => {});
  entrySignedIn = false;
  entryStatus('');
  if (method === 'google') {
    modal('Continue with Google', make('p', 'Finish sign-in in your system browser. You can then link or create a local profile.'),
      button('Cancel Google sign-in', close));
  }
  const dialog = $('dialog');
  dialog.addEventListener('close', close, { once: true });
  try {
    const authResult = await action('entry-' + method, fields);
    if (authResult?.verificationRequired) {
      dialog.removeEventListener('close', close);
      return authResult;
    }
    entrySignedIn = true;
    entryStatus('Signed in. Unlock an existing profile or create one, then select the link option to connect it.');
    dialog.removeEventListener('close', close);
    dialog.close();
    return authResult;
  } finally { dialog.removeEventListener('close', close); }
}
function openEntryAuthModal(initialMode = 'signin') {
  let mode = initialMode;
  const notice = make('p', '', 'auth-modal-info'); notice.hidden = true;
  const form = make('form', undefined, 'auth-modal-form');
  const nameInput = input('', 'text', 100); nameInput.autocomplete = 'name'; nameInput.placeholder = 'Alex Rivera';
  const nameField = field('Full name', nameInput);
  const email = input('', 'email', 254), password = input('', 'password', 128);
  email.required = password.required = true;
  email.autocomplete = 'username'; email.placeholder = 'you@university.edu';
  const meter = authMeter();
  password.oninput = () => { if (mode === 'signup') meter.update(password.value); };
  const submit = make('button', 'Sign in with email', 'primary');
  submit.type = 'submit';
  const { tabs } = createHostedTabs(initialMode, next => {
    mode = next;
    const isSignup = next === 'signup';
    $('dialog-title').textContent = isSignup ? 'Create your account' : 'Continue with email';
    nameField.hidden = !isSignup;
    nameInput.required = isSignup;
    meter.wrap.hidden = !isSignup;
    password.minLength = isSignup ? 8 : 0;
    password.autocomplete = isSignup ? 'new-password' : 'current-password';
    password.placeholder = isSignup ? 'Minimum 8 characters' : 'Enter your password';
    submit.textContent = isSignup ? 'Create account' : 'Sign in with email';
    notice.hidden = true;
    $('dialog-error').hidden = true;
    if (isSignup) meter.update(password.value);
  });
  form.append(nameField, field('Email', email), passwordField('Password', password), meter.wrap, submit);
  form.onsubmit = event => {
    event.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    notice.hidden = true;
    $('dialog-error').hidden = true;
    run(async () => {
      try {
        const payload = mode === 'signup'
          ? { name: nameInput.value.trim(), email: email.value.trim(), password: password.value }
          : { email: email.value.trim(), password: password.value };
        const result = await entrySignIn(mode === 'signup' ? 'signup' : 'email', payload);
        if (result?.verificationRequired) {
          notice.textContent = 'Account created. Check your inbox for verification, then sign in.';
          notice.hidden = false;
        }
      } finally { submit.disabled = false; password.value = ''; meter.update(''); }
    });
  };
  modal(initialMode === 'signup' ? 'Create your account' : 'Continue with email', tabs, notice, form);
}
$('entry-google').onclick = () => run(() => entrySignIn('google'));
$('entry-email').onclick = () => openEntryAuthModal('signin');
if ($('entry-signup')) $('entry-signup').onclick = () => openEntryAuthModal('signup');
function profileMode(create) {
  creating = create;
  $('profile-title').textContent = create ? 'Create a local profile' : 'Open your local profile';
  $('existing-label').hidden = create;
  $('name-label').hidden = !create;
  $('profile-name').required = create;
  $('passphrase').minLength = create ? 8 : 0;
  $('passphrase').autocomplete = create ? 'new-password' : 'current-password';
  $('profile-submit').textContent = create ? 'Create profile' : 'Unlock profile';
  $('toggle-profile').textContent = create ? 'Open an existing local profile' : 'Create an offline profile';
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
      linkHosted: entrySignedIn && $('entry-link').checked,
    });
    data = profile.state;
    if (isNewProfile) data = await action('settings', { theme: 'dark' });
    lessonContext = true;
    localStorage.setItem('last-profile', profile.id);
    $('passphrase').value = '';
    $('profile-name').value = '';
    const status = await action('status');
    registry = status.sources; emailAvailable = status.hostedEmailAvailable;
    gatewayStatus = status.gatewayAvailable ? 'authentication_required' : 'offline';
    connected = status.gatewayAuthenticated; offlineHelp = !connected;
    const unlocked = profile;
    action('gateway-check').then(value => {
      if (profile === unlocked && !connected) { gatewayStatus = value; renderGatewayStatus(); }
    }).catch(() => {});
    $('navigation').hidden = false; $('history-nav').hidden = false; $('lock').hidden = false; $('gateway').hidden = true;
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
  entrySignedIn = false;
  entryStatus('');
  profile = data = draft = null;
  checkpoint = checkpointMode = null;
  currentSemester = currentSubject = null;
  clearInterval(focusTimer); focus = null;
  clearInterval(readingTimer); reading = null;
  historyIndex = -1; navigationHistory = [];
  connected = offlineHelp = false; gatewayStatus = 'offline'; hostedDraft = gatewayOperation = null;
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
  $('navigation').hidden = true; $('history-nav').hidden = true; $('lock').hidden = true; $('gateway').hidden = false;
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
  if (view !== 'workspace') stopReading();
  rememberLocation();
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
    const title = make('h1', { library: 'My learning', planner: 'Plan a course', chats: 'Chats', settings: 'Settings', semester: 'My semester',
      sessions: 'Study sessions' }[view]);
    title.id = 'page-title';
    sheet.append(title);
    $('page').replaceChildren(sheet);
    $('page').scrollTop = 0;
    ({ library: libraryPage, planner: plannerPage, chats: chatPage, settings: settingsPage, semester: semesterPage, sessions: sessionsPage })[view](sheet);
  }
}
function rememberLocation() {
  const location = { view, courseId: view === 'workspace' ? activeCourse()?.id : undefined,
    lessonId: view === 'workspace' ? activeLesson()?.id : undefined, threadId: activeChat()?.id,
    semester: view === 'semester' ? currentSemester : undefined, subject: view === 'semester' ? currentSubject : undefined };
  if (!historyRestoring && JSON.stringify(location) !== JSON.stringify(navigationHistory[historyIndex])) {
    navigationHistory.splice(++historyIndex, Infinity, location);
    if (navigationHistory.length > 80) { navigationHistory.shift(); historyIndex--; }
  }
  $('go-back').disabled = historyIndex <= 0; $('go-back').title = historyIndex <= 0 ? 'No earlier view' : 'Alt+Left';
  $('go-forward').disabled = historyIndex >= navigationHistory.length - 1;
  $('go-forward').title = $('go-forward').disabled ? 'No later view' : 'Alt+Right';
}
async function restoreLocation(direction) {
  if (working || gatewayOperation) throw Error('Finish or stop the current reply first.');
  const target = historyIndex + direction, location = navigationHistory[target];
  if (!location) return;
  historyRestoring = true;
  try {
    if (location.courseId && data.courses.some(row => row.id === location.courseId)) {
      stopReading();
      await update('navigate', { courseId: location.courseId, lessonId: location.lessonId });
    }
    if (location.threadId && data.threads.some(row => row.id === location.threadId)) await update('thread-open', { id: location.threadId });
    currentSemester = location.semester; currentSubject = location.subject;
    historyIndex = target;
    openView(location.view);
  } finally { historyRestoring = false; }
}
$('go-back').onclick = () => run(() => restoreLocation(-1));
$('go-forward').onclick = () => run(() => restoreLocation(1));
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
  if (event.altKey && !event.ctrlKey && !event.metaKey && !event.isComposing && profile && !$('dialog').open
    && !event.target.closest('input, textarea, select, [contenteditable=true]') && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
    event.preventDefault(); run(() => restoreLocation(event.key === 'ArrowLeft' ? -1 : 1)); return;
  }
  if ((!event.ctrlKey && !event.metaKey) || event.altKey || !profile || $('dialog').open || event.isComposing
    || event.target.closest('input, textarea, select, [contenteditable=true]')) return;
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
    details.append(make('h2', course.title), make('p', lessons.filter(item => item.quiz && course.progress[item.id]?.complete).length + ' of ' + lessons.filter(item => item.quiz).length + ' checkpoints passed', 'muted'));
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
  if (hostedDraft) { renderHostedDraft(root); return; }
  if (data.gatewayDraft) {
    root.append(make('p', 'A hosted course draft is saved on this device.', 'muted'),
      button('Resume hosted course draft', () => { hostedDraft = data.gatewayDraft; openView('planner'); }));
  }
  if (draft) {
    const artifact = make('section', undefined, 'planning-artifact');
    artifact.append(make('div', 'Pip · Curriculum draft', 'planning-speaker'), make('h2', 'Review your curriculum'),
      make('p', 'Edit the outline and schedule before adding this course to My learning.', 'muted'));
    renderDraft(artifact);
    root.append(artifact);
    return;
  }
  draftMount = make('div');
  const publicSource = input(planning?.publicSource || '', 'url', 600);
  publicSource.oninput = () => { planning = { ...(planning || freshPlan()), publicSource: publicSource.value }; };
  root.append(make('p', connected ? 'Generate a source-grounded course with hosted AI, or author lessons locally.' :
    'Hosted generation requires a connection. Local syllabus imports create an outline for you to author.', 'muted'), draftMount);
  if (!connected) root.append(button('Connect hosted AI', connectionDialog));
  else root.append(field('Optional authoritative public reference URL', publicSource));
  visuals.planner(draftMount, {
    initial: planning || freshPlan(),
    onChange: value => { planning = { ...value, publicSource: publicSource.value, academicSubject: planning?.academicSubject }; },
    pickSyllabus: () => action('pick-syllabus'),
    onDraft: async value => {
      if (connected && !value.syllabus?.trim()) {
        if (data.gatewayDraft) { hostedDraft = data.gatewayDraft; openView('planner'); return; }
        const levels = { 'Starting out': 'beginner', 'Some experience': 'intermediate', 'Review': 'review' };
        const fields = { topic: (value.topic.trim() || value.goal.trim()).slice(0, 180), level: levels[value.level] || 'beginner' };
        const sourceUrl = publicSource.value.trim();
        const sourceUrls = sourceUrl ? [sourceUrl] : [];
        const academicSubject = planning?.academicSubject;
        reviewHosted('Research and draft a public curriculum', { ...fields, ...(sourceUrls.length ? { sourceUrls } : {}) }, async () => {
          await update('gateway-draft-create', { approve: true, fields, sourceUrls, minutes: Number(value.minutes) || 25, academicSubject });
          hostedDraft = data.gatewayDraft;
          await finishHostedOutline(hostedDraft);
        });
        return;
      }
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
async function finishHostedOutline(plan) {
  const owner = profile;
  try {
    const result = await gatewayTask('outline', { ...plan.fields, ...(plan.sources.length ? { sourceUrls: plan.sources } : {}) });
    const outline = result.events.find(event => event.type === 'outline')?.data.draft;
    if (!outline) throw Error('No validated outline was returned.');
    if (profile !== owner || data.gatewayDraft?.id !== plan.id) return;
    const sources = [...new Set(result.events.filter(event => event.type === 'source').map(event => event.data.url))].slice(0, 3);
    await update('gateway-draft-save-outline', { draftId: plan.id, outline, sources: sources.length ? sources : plan.sources });
    hostedDraft = data.gatewayDraft;
    openView('planner');
  } catch (error) {
    if (profile !== owner) return;
    openView('planner');
    throw Error((error.message || 'Outline generation stopped.') + ' Your draft is saved on this device. Resume generation later.');
  }
}
function reviewHosted(title, fields, job) {
  const form = make('form'), approval = make('input');
  approval.type = 'checkbox'; approval.required = true;
  const submit = button('Continue with hosted AI', () => {}, 'primary');
  submit.type = 'submit'; submit.onclick = null;
  form.append(make('p', 'The request below goes to the hosted gateway. It can retrieve public educational sources.'),
    make('pre', JSON.stringify(fields, null, 2)), field('I reviewed the request and it contains only public study material', approval), submit);
  form.onsubmit = event => { event.preventDefault(); $('dialog').close(); run(job); };
  modal(title, form);
}
async function gatewayTask(type, fields) {
  if (gatewayOperation) throw Error('Finish or stop the current request first.');
  const envelope = { version: 1, requestId: crypto.randomUUID(), type, publicOnly: true, input: fields };
  gatewayOperation = envelope.requestId;
  const owner = profile, events = [];
  const unsubscribe = study.onGatewayEvent(event => { if (event.requestId === envelope.requestId) events.push(event); });
  modal('Hosted AI · ' + type, make('p', 'Waiting for a verified result…'),
    button('Stop generation', () => study.stopGateway()));
  const dialog = $('dialog');
  const cancel = () => { study.stopGateway(); };
  dialog.addEventListener('cancel', cancel);
  $('close-dialog').addEventListener('click', cancel);
  try {
    const result = await study.gateway(envelope);
    if (profile !== owner || result.type !== 'complete') {
      const code = result.data.code;
      if (code === 'unauthorized') { connected = false; offlineHelp = true; }
      gatewayStatus = gatewayLabels[code] ? code : code === 'cancelled' ? 'connected' : 'incomplete';
      throw Error(result.data.message || 'Generation did not finish.');
    }
    gatewayStatus = 'connected';
    return { result, events };
  } catch (error) {
    if (gatewayStatus === 'connected' && !/cancelled/i.test(error.message)) gatewayStatus = 'incomplete';
    throw error;
  } finally {
    unsubscribe(); gatewayOperation = null;
    dialog.removeEventListener('cancel', cancel); $('close-dialog').removeEventListener('click', cancel);
    if (dialog.open) dialog.close();
    renderGatewayStatus();
  }
}
function renderHostedDraft(root) {
  const plan = hostedDraft;
  const discard = button('Discard hosted outline', async () => {
    await update('gateway-draft-discard', { draftId: plan.id });
    hostedDraft = null; openView('planner');
  });
  if (!plan.outline) {
    root.append(make('h2', plan.fields.topic), make('p', 'The outline still needs to be generated. Your request is saved on this device.', 'muted'),
      button('Resume outline generation', () => {
        if (!connected) { connectionDialog(); return; }
        const fields = { ...plan.fields, ...(plan.sources.length ? { sourceUrls: plan.sources } : {}) };
        reviewHosted('Research and draft a public curriculum', fields, () => finishHostedOutline(plan));
      }, 'primary'), discard);
    return;
  }
  root.append(make('h2', plan.outline.title),
    make('p', 'Review the outline and prerequisites. Each module becomes study-ready only after you approve its generated content.', 'muted'));
  const outline = make('ol');
  for (const module of plan.outline.modules) {
    const row = make('li', module.title + ' · ' + module.objective);
    const lessons = make('ul');
    for (const lesson of module.lessons) lessons.append(make('li', lesson.title + ' · ' + lesson.minutes + ' min'));
    row.append(lessons); outline.append(row);
  }
  root.append(outline, discard, button(plan.approved ? 'Resume first module' : 'Approve outline and generate first module',
    () => generateModule(plan, plan.outline.modules[0]), 'primary'));
}
function generateModule(plan, target, localCourse) {
  if (!connected) { connectionDialog(); return; }
  const fields = { ...plan.fields, outline: plan.outline, moduleId: target.id, ...(plan.sources?.length ? { sourceUrls: plan.sources } : {}) };
  reviewHosted('Generate ' + target.title, fields, async () => {
    if (plan.id && !plan.approved) {
      await update('gateway-draft-approve', { draftId: plan.id, approve: true });
      hostedDraft = data.gatewayDraft;
    }
    let result;
    try { result = await gatewayTask('module', fields); }
    catch (error) {
      if (plan.id && data?.gatewayDraft?.id === plan.id) {
        openView('planner');
        throw Error(error.message + ' Your approved outline is saved. Resume this module later.');
      }
      throw error;
    }
    const content = result.events.find(event => event.type === 'module')?.data.draft;
    if (!content) throw Error('No validated module was returned.');
    const evidence = result.events.filter(event => event.type === 'source').map(event => event.data);
    const section = make('section');
    for (const lesson of content.lessons) {
      const reviewed = target.lessons.find(row => row.id === lesson.id);
      section.append(make('h3', reviewed.title), make('p', lesson.body), make('p', lesson.example.text),
        make('p', 'Checkpoint: ' + lesson.assessment.question));
      for (const citation of lesson.citations) {
        const ref = evidence.find(source => source.id === citation.sourceId);
        if (ref) section.append(make('p', ref.title + ' · ' + ref.locator), make('blockquote', citation.quote));
      }
    }
    modal('Review generated module', section, button('Approve module and open lesson', async () => {
      await update('gateway-approve-module', { approve: true, draftId: plan.id, courseId: localCourse?.id, minutes: plan.minutes,
        outline: plan.outline, module: content, sources: evidence, level: plan.fields.level, topic: plan.fields.topic,
        academicSubject: plan.academicSubject, reviewedSourceUrls: plan.sources });
      const id = activeCourse().modules.at(-1).lessons[0].id;
      hostedDraft = null; draft = null;
      $('dialog').close();
      if (localCourse) await openLesson(id, true);
      openView('workspace');
    }, 'primary'));
  });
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
  root.append(grid);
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
    const plan = await action('plan-draft', {...draft,academicSubject:planning?.academicSubject});
    modal('Draft timetable', timetableList(plan), button('Back to draft', () => $('dialog').close(), 'primary'));
  }), button('Discard draft', () => { draft = null; openView('planner'); }, 'quiet'), button('Approve course', async () => {
    await update('course-save', { ...draft, academicSubject: planning?.academicSubject });
    draft = null; planning = null; openView('workspace');
  }, 'primary'));
  root.append(commands);
  const existing = data.courses.find(item => item.id === draft.id);
  if (existing) root.append(button('Review timetable', () => showPlan(existing, draft.minutes), 'quiet'));
}
function combined(node) { node.classList.add('full'); return node; }
function newLesson() {
  return { id: crypto.randomUUID(), title: 'New lesson', objective: 'Describe the main idea in your own words.', body: 'Add your course explanation.',
    type: 'Reading', minutes: 25, example: '', requires: [], sources: [], quiz: null };
}
function timetableList({days,summary,feasibility}) {
  const content = make('div');
  if (summary) content.append(make('p',summary));
  if (feasibility?.shortfallMinutes) {
    content.append(make('p','Keep the target and study the lessons that fit first. Edit your availability in Checkpoint timetable to preview more work.'));
    const deferred=make('ul');
    for(const item of feasibility.missing)deferred.append(make('li',item.label+' · '+item.minutes+' min unscheduled'));
    content.append(deferred);
  }
  if (!days.length&&!feasibility?.requiredMinutes) content.append(make('p', 'You have no remaining lessons or revisions due.'));
  const hhmm = value => String(Math.floor(value/60)).padStart(2,'0')+':'+String(value%60).padStart(2,'0');
  for (const [index, day] of days.entries()) {
    content.append(make('h3', (day.date||'Day '+(index+1))+' · '+day.minutes+' min'));
    const list = make('ul');
    for (const item of day.items) {
      const slot=day.date&&!feasibility.assumedWindows ? hhmm(item.start)+'–'+hhmm(item.end)+' · ' : '';
      list.append(make('li',slot+(item.revision?'Review: ':'')+item.title+' · '+item.minutes+' min'));
    }
    content.append(list);
  }
  return content;
}
async function showPlan(course, minutes = course.minutes) {
  const plan = await action('plan', { courseId: course.id, minutes });
  const content = timetableList(plan);
  if (course.timetable) content.prepend(make('p', course.timetable.invalidated ?
    'Your academic calendar changed. Review this timetable again before using it.' :
    'Last accepted '+new Date(course.timetable.accepted).toLocaleDateString()+'.','muted'));
  const limit = input(minutes, 'number'); limit.min = 5; limit.max = 120;
  content.append(field('Minutes available per day', limit), button('Preview new limit', () => showPlan(course, Number(limit.value))));
  modal('Suggested timetable', content, button('Dismiss', () => $('dialog').close()), button('Accept timetable', async () => {
    await update('plan-accept', { courseId: course.id, minutes, preview:JSON.stringify(plan.days) });
    if (draft?.id === course.id) draft.minutes = minutes;
    $('dialog').close();
  }, 'primary'));
}
async function openLesson(key, override = false) {
  stopReading();
  const course = activeCourse(), lesson = rows(course).find(item => item.id === key);
  if (!override && lesson.requires.some(id => !course.progress[id]?.complete)) {
    const required = rows(course).filter(item => lesson.requires.includes(item.id) && !course.progress[item.id]?.complete);
    confirmAction('A lesson comes first', 'Recommended preparation: ' + required.map(item => item.title).join(', ') + '.',
      'Open this lesson anyway', () => openLesson(key, true));
    return;
  }
  passage = ''; lessonContext = true; reveal = false;
  checkpoint = checkpointMode = null;
  $('article').dataset.selected = '';
  await update('navigate', { courseId: course.id, lessonId: key });
  $('player').classList.remove('outline-open');
  renderLesson();
  $('lesson-title').focus({ preventScroll: true });
}
function renderOutline(course, lesson) {
  const root = $('outline'), header = make('div', undefined, 'index-head');
  const all = rows(course), assessed = all.filter(item => item.quiz), finished = assessed.filter(item => course.progress[item.id]?.complete).length;
  const progress = make('progress'); progress.max = Math.max(assessed.length, 1); progress.value = finished;
  progress.setAttribute('aria-label', 'Passed checkpoints');
  header.append(make('h2', course.title), progress, make('div', finished + ' of ' + assessed.length + ' checkpoints passed', 'muted'),
    button('Timetable', () => showPlan(course), 'quiet'));
  root.replaceChildren(header);
  for (const [index, mod] of course.modules.entries()) {
    const group = make('details'), list = make('div', undefined, 'index-list');
    group.open = modulesOpen.get(mod.id) ?? mod.lessons.some(row => row.id === lesson.id);
    group.ontoggle = () => modulesOpen.set(mod.id, group.open);
    group.append(make('summary', (index + 1) + '. ' + mod.title));
    for (const item of mod.lessons) {
      const done = course.progress[item.id]?.complete, read = course.progress[item.id]?.manualComplete, locked = item.requires.some(id => !course.progress[id]?.complete);
      const choose = button('', () => openLesson(item.id), 'index-item');
      const glyph = make('span', done ? '✓' : item.id === lesson.id ? '●' : '○');
      glyph.setAttribute('aria-hidden', 'true');
      const label = make('span', item.title);
      label.append(make('small', done ? item.type + ' · Checkpoint passed' : read ? item.type + (course.progress[item.id]?.legacyManualCompletion ? ' · Previously marked complete (not assessed)' : ' · Marked read') : locked ? item.type + ' · Prerequisite' : item.type));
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
  startReading(course, lesson);
  rememberLocation();
  const article = $('article'), scroll = $('reading-scroll'), currentScroll = scroll.scrollTop;
  renderOutline(course, lesson);
  const title = make('h1', lesson.title); title.id = 'lesson-title'; title.tabIndex = -1;
  article.replaceChildren(make('div', course.title + ' / ' + lesson.module.title, 'crumb'),
    title, make('div', lesson.type + ' · ' + lesson.minutes + ' min', 'lesson-meta'),
    make('h2', 'Learning objective'), make('p', lesson.objective, 'objective'));
  renderProse(article, lesson.body);
  const transfer=transferAssessment(lesson);
  if (lesson.example && (!transfer || reveal)) article.append(make('h2', 'Worked example'), make('p', lesson.example, 'example'));
  if (lesson.practice) {
    const practice = lesson.practice;
    article.append(make('h2', 'Authored lesson practice'));
    const items = make('dl');
    for (const [label, value] of [
      ['Prerequisites', practice.prerequisites], ['Common misconception', practice.misconception],
      ['Guided practice', practice.guided], ['Independent practice', practice.independent],
    ]) items.append(make('dt', label), make('dd', value));
    const mastery = make('details');
    mastery.append(make('summary', 'Check your practice'), make('p', practice.mastery));
    article.append(items, mastery);
  }
  if (lesson.title === 'AVL rotations' && lesson.sources.includes('avl') && (!transfer || reveal)) {
    const diagram = make('pre', '      30                 20\n     /                  /  \\\n    20       →         10  30\n   /\n  10', 'diagram');
    diagram.setAttribute('role', 'img');
    diagram.setAttribute('aria-label', 'Rotate right at 30. The new root is 20, with left child 10 and right child 30.');
    article.append(diagram);
  }
  if (lesson.quiz) article.append(quizUI(course, lesson, record), studyCalendar(course));
  const hostedSources = course.gatewayEvidence?.[lesson.id] || [];
  if (hostedSources.length) {
    article.append(make('h2', 'Verified sources'));
    for (const source of hostedSources) article.append(button(source.title, () => action('gateway-open-source', {
      courseId: course.id, lessonId: lesson.id, sourceId: source.id,
    })), make('small', source.publisher + ' · ' + source.locator, 'muted'), make('blockquote', source.quote));
  } else if (lesson.sources.length) {
    article.append(make('h2', 'Sources'));
    for (const key of lesson.sources) {
      const link = sourceButton(key);
      if (link) article.append(link, make('small', registry[key].type + ' · ' + registry[key].license, 'muted'));
    }
  } else article.append(make('p', 'Learner-authored material · No verified external source is attached.', 'muted'));
  if (lesson.locator) {
    article.append(make('p', (course.syllabusName || 'Local syllabus outline') + ' · ' + lesson.locator, 'muted'));
  }
  if (record.legacyManualCompletion && record.manualComplete) article.append(make('p', 'Previously marked complete. Your reading is retained; no checkpoint pass was recorded.', 'muted'));
  const rating = select(['Easy', 'About right', 'Hard'], record.difficulty || 'About right');
  rating.onchange = () => run(() => progressChange(course, lesson, 'difficulty', rating.value));
  const ratingRow = field('How did this lesson feel?', rating);
  article.append(ratingRow);
  const all = rows(course), index = all.findIndex(row => row.id === lesson.id), navigation = $('reader-bottom');
  const previous = button('← Previous', () => openLesson(all[index - 1].id));
  previous.disabled = !index;
  if (!index) previous.title = 'This is the first available lesson.';
  const completed = course.gatewayModules?.map(module => module.remoteId) || [];
  const outstanding = course.gatewayOutline?.modules.find(module => !completed.includes(module.id));
  const next = index < all.length - 1 ? button('Next →', () => openLesson(all[index + 1].id)) :
    outstanding ? button('Generate next module', () => generateModule({
      outline: course.gatewayOutline, minutes: course.minutes, fields: course.gatewayIntent || { topic: course.title, level: 'beginner' },
      sources: course.gatewaySourceUrls
        ?? [...new Set(Object.values(course.gatewayEvidence || {}).flatMap(rows => rows.map(row => row.url)))].slice(0, 3),
    }, outstanding, course)) : button('Return to course overview', () => openView('library'));
  const done = button(record.manualComplete ? 'Undo read' : 'Mark as read', async () => {
    await progressChange(course, lesson, 'read', !record.manualComplete);
    renderLesson(false);
    emotion(record.manualComplete ? 'reading' : 'happy');
    $('reader-bottom').children[1].focus();
  }, 'primary');
  navigation.replaceChildren(previous, done, next);
  if (record.complete && lesson.quiz) navigation.append(button('Reset checkpoint', () => {
    confirmAction('Reset checkpoint?', 'This clears the saved checkpoint result and attempts for this lesson. Your reading marker stays.',
      'Reset checkpoint', async () => { await progressChange(course, lesson, 'reset-assessment', true); renderLesson(false); });
  }, 'quiet'));
  emotion('reading');
  renderChat();
  requestAnimationFrame(() => { scroll.scrollTop = restore ? record.scroll || 0 : currentScroll; positionPip(); });
}
function stopReading() {
  clearInterval(readingTimer);
  if (reading && profile) action('study-timing', { ...reading, event: 'stop' }).catch(() => {});
  reading = null;
}
function startReading(course, lesson) {
  if (reading?.lessonId === lesson.id) return;
  stopReading();
  reading = { courseId: course.id, lessonId: lesson.id };
  action('study-timing', { ...reading, event: 'start' }).catch(() => {});
  readingTimer = setInterval(() => {
    if (!reading) return;
    const event = document.hasFocus() && Date.now() - lastActivity <= 120000 ? 'heartbeat' : 'stop';
    action('study-timing', { ...reading, event }).catch(() => {});
  }, 15000);
}
function progressChange(course, lesson, fieldName, value) {
  return update('progress', { courseId: course.id, lessonId: lesson.id, field: fieldName, value });
}
function studyCalendar(course) {
  const panel = make('details'), edit = course.revision;
  panel.open = Boolean(edit && !edit.declined);
  const windows = area(course.calendar?.input || '', 12000);
  windows.placeholder = 'YYYY-MM-DD 18:00 19:00';
  const report = make('pre', course.calendar?.summary || 'Include the next lesson from other courses and exclude semester meetings.');
  report.style.whiteSpace = 'pre-wrap';
  panel.append(make('summary', 'Checkpoint timetable'), report, field('Available windows · one date, start and end per line', windows),
    button('Commit timetable', async () => {
      if (course.calendar && !confirm('Replace your existing timetable and its revision?')) return;
      await update('calendar-commit', {courseId:course.id, windows:windows.value});
      renderLesson(false);
    }));
  if (edit) {
    const comparison = make('pre', edit.evidence+'\n'+edit.after.reason+'\nPrevious\n'+edit.before.summary+'\nProposed\n'+edit.after.summary);
    comparison.style.whiteSpace = 'pre-wrap';
    panel.append(comparison);
    for (const choice of edit.declined ? ['Reconsider'] : edit.applied ? ['Undo'] : ['Apply','Decline']) {
      panel.append(button(choice, async () => {
        await update('calendar-choice', {courseId:course.id, choice});
        renderLesson(false);
      }));
    }
  }
  return panel;
}
function quizUI(course, lesson, record) {
  const form = make('form'), group = make('fieldset', undefined, 'quiz');
  const last = reveal ? record.attempts?.at(-1) : null;
  const transfer=transferAssessment(lesson);
  const key=profile.id+':'+course.id+':'+lesson.id;
  const mode=(last?.mode ?? checkpointMode ?? (checkpoint?.key===key?checkpoint.attempt.mode:null) ?? record.checkpointAttempt?.mode)==='transfer'&&transfer
    ? 'transfer' : 'base';
  const quiz=mode==='transfer'?transfer:lesson.quiz;
  let writes=Promise.resolve();
  const write=attempt=>{
    const value=structuredClone(attempt);
    writes=writes.then(()=>action('progress',{courseId:course.id,lessonId:lesson.id,field:'checkpoint-attempt',value}));
    return writes;
  };
  let attempt;
  if(last)attempt=last;
  else if(checkpoint?.key===key&&isAssessmentAttempt(quiz,checkpoint.attempt))attempt=checkpoint.attempt;
  else if(!checkpointMode&&isAssessmentAttempt(quiz,record.checkpointAttempt))attempt=structuredClone(record.checkpointAttempt);
  else {
    attempt={...startAssessment(quiz,{id:crypto.randomUUID(),assisted:repeatedWithFeedback(record,quiz)}),mode};
    write(attempt).catch(showError);
  }
  if(!last)checkpoint={key,attempt};
  checkpointMode=null;
  group.append(make('legend', mode==='transfer'?'Transfer checkpoint':'Checkpoint'), make('p', quiz.question));
  if (!last && record.attempts?.length) {
    const attempts = record.attempts.length;
    group.append(make('p', attempts + (attempts === 1 ? ' attempt' : ' attempts') + ' · Latest ' +
      (record.attempts.at(-1).correct ? 'correct' : 'incorrect'), 'muted'),
    button('Review last answer', () => { reveal = true; renderLesson(false); $('quiz-feedback').focus({ preventScroll: true }); }, 'quiet'));
  }
  const labels=new Map(assessmentChoices(quiz).map(choice=>[choice.id,choice.label]));
  const order=isAssessmentAttempt(quiz,attempt)?attempt.order:[...labels.keys()];
  for (const id of order) {
    const radio = input(id, 'radio'); radio.name = 'choice'; radio.value = id;
    radio.checked = id === (last?choiceId(last.choice):attempt.selected); radio.disabled = !!last; radio.required = true;
    radio.onchange=()=>{attempt.selected=id;write(attempt).catch(showError)};
    const label = make('label', undefined, 'choice'); label.append(radio, make('span', labels.get(id))); group.append(label);
  }
  if (last) {
    const mistake=last.correct?'':quiz.mistakes?.[last.choice];
    const feedback = make('p', (last.correct ? 'Correct. ' : 'Try again. ') +
      (mistake?mistake+' ':'') + quiz.explanation+(last.assisted?' This attempt used guidance.':'')+
      (!last.correct&&record.complete?' Your earlier completion is kept.':''));
    feedback.id = 'quiz-feedback'; feedback.tabIndex = -1; feedback.setAttribute('role', 'status');
    group.append(feedback, button('Retry checkpoint', () => {
      reveal = false; checkpoint=null; checkpointMode=mode; renderLesson(false); $('article').querySelector('[name=choice]').focus();
    }));
    if(transfer&&mode==='base')group.append(button('Try a different example',()=>{
      reveal=false;checkpoint=null;checkpointMode='transfer';renderLesson(false);
      $('article').querySelector('[name=choice]').focus();
    }));
  } else {
    if(transfer){
      const hint=make('details');
      hint.append(make('summary','Show a hint'),make('p',quiz.hint||lesson.example));
      hint.ontoggle=()=>{if(hint.open){attempt.assisted=true;write(attempt).catch(showError)}};
      group.append(hint);
    }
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
        const selection=new FormData(form).get('choice');
        if(!selection)return;
        await writes;
        await progressChange(course, lesson, 'answer', {id:attempt.id,selection});
        checkpoint=null;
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
    }), button('Remove excerpt', async () => {
      await update('material-remove', { courseId: course.id, id: item.id });
      passage = '';
      retryInput = null;
      renderContext();
      materials();
    }, 'quiet'));
    content.append(block);
  }
  const localQuestion = input($('question').value.trim().slice(0,550), 'search', 550);
  const localResults = make('div');
  localResults.setAttribute('aria-live','polite');
  const findEvidence = button('Find evidence in course documents', async () => {
    const question = localQuestion.value.trim();
    if (!question) { localQuestion.focus(); return; }
    const {status, hits}=await action('material-evidence', {courseId:course.id,question});
    const headings={
      supported:'These local passages address the question',
      related:'Related local passages · check what they actually say',
      conflict:'These passages disagree. Confirm the source before using either claim.',
      unsupported:'No local passage supports an answer. Add a source that addresses the question.',
    };
    localResults.replaceChildren(make('strong', headings[status]));
    for(const hit of hits)localResults.append(make('p',hit.label,'muted'),make('blockquote',hit.text));
  });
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
  }, 'primary'), make('h3','Local document evidence'), field('Question for your documents',localQuestion),findEvidence,localResults,
  make('h3', 'Verified reference library'), field('Search references', query), search, webSearch, results);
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
  for (const reference of turn.references || []) node.append(make('small', reference.title + ' · ' + reference.url, 'muted'));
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
  renderGatewayStatus();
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
    const learner = data.academic?.learner || {};
    const due = data.courses.flatMap(course => Object.values(course.progress)).filter(record => record.reviewAt && record.reviewAt <= Date.now()).length;
    const dayNumber = date => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
    const now=new Date();
    const todayKey=[now.getFullYear(),now.getMonth()+1,now.getDate()].map(part=>String(part).padStart(2,'0')).join('-');
    const today = data.courses.flatMap(course => {
      if (!course.timetable || course.timetable.invalidated) return [];
      const days=course.timetable.days;
      const day=days.some(value=>value.date)?days.find(value=>value.date===todayKey):
        days[dayNumber(now)-dayNumber(new Date(course.timetable.accepted))];
      return (day?.items || []).filter(item => item.revision || !course.progress[item.lessonId]?.complete)
        .map(item => item.title + ' · ' + item.minutes + ' min');
    });
    const exams = (data.academic?.semesters || []).filter(row => !row.archived).flatMap(row => row.deadlines)
      .filter(row => row.kind === 'Exam' && row.date >= todayKey).sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 3).map(row => row.title + ' · ' + row.date);
    visuals.start(anchor, {
      name: learner.preferredName || profile.name, academic: [learner.programme, learner.semester, learner.college || learner.university].filter(Boolean).join(' · '),
      lesson: activeLesson()?.title, due, today: [...new Set(today)].slice(0, 3), exams: [...new Set(exams)], onContinue: () => openView('workspace'),
      onPlan: () => openView('planner'),
      onOnce: () => sessionEditor('one-time'), onRevision: () => sessionEditor('revision'),
      onFocus: focusDialog, onSemester: () => openView('semester'),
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
const learnerLabels = { preferredName: 'Preferred name', university: 'University', college: 'College or campus',
  programme: 'Degree programme', specialization: 'Specialization', year: 'Academic year', semester: 'Semester',
  goals: 'Learning or examination goals', language: 'Language', style: 'Explanation style',
  availability: 'Weekly availability', proficiency: 'Proficiency and revision needs', accessibility: 'Accessibility preferences' };
function editFields(title, labels, original, label, save) {
  const form = make('form'), controls = {};
  const grid = make('div', undefined, 'field-grid');
  for (const [key, caption] of Object.entries(labels)) {
    const control = input(original[key] || '', 'text', 300);
    controls[key] = control;
    grid.append(field(caption, control));
  }
  const submit = button(label, () => {}, 'primary');
  submit.type = 'submit'; submit.onclick = null;
  form.append(grid, submit);
  form.onsubmit = event => {
    event.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    run(async () => {
      try {
        await save(Object.fromEntries(Object.entries(controls).map(([key, control]) => [key, control.value])));
        $('dialog').close();
      } finally { submit.disabled = false; }
    });
  };
  modal(title, form);
}
function learnerDialog() {
  editFields('Learner profile', learnerLabels, data.academic?.learner || {}, 'Save learner profile', async fields => {
    await update('learner-save', fields); openView(view);
  });
}
function selectedTerm() { return data.academic?.semesters.find(row => row.id === currentSemester); }
function semesterPage(root) {
  const term = selectedTerm();
  if (term) { semesterDetail(root, term); return; }
  root.append(button('Create semester', () => semesterDialog(), 'primary'));
  const records = data.academic?.semesters || [];
  if (!records.length) root.append(make('p', 'Create a semester to organize your subjects, timetable and academic references.', 'muted'));
  for (const row of records) {
    const card = make('section', undefined, 'list-row');
    card.append(make('h2', row.title), make('p', [row.university, row.programme, row.term, row.archived ? 'Archived' : 'Active'].filter(Boolean).join(' · ')),
      button('Open ' + row.title, () => { currentSemester = row.id; openView('semester'); }));
    root.append(card);
  }
  root.append(button('Global reference library', () => {
    const section = make('section');
    let count = 0;
    for (const semester of records) for (const subject of semester.subjects) for (const book of subject.books) {
      count++;
      section.append(make('h3', book.title), make('p', semester.title + ' · ' + subject.name + ' · ' + book.classification));
    }
    if (!count) section.append(make('p', 'Approved textbook references will appear here.'));
    modal('Reference library', section);
  }));
}
function semesterDialog(term) {
  const learner = data.academic?.learner || {};
  const labels = { title: 'Semester title', university: 'University', college: 'College', programme: 'Programme',
    specialization: 'Specialization', year: 'Academic year', term: 'Semester or term' };
  editFields(term ? 'Edit semester' : 'Create a semester', labels, term || { ...learner, term: learner.semester },
    'Save semester', async fields => {
      await update('semester-save', { ...fields, id: term?.id });
      currentSemester = term?.id || data.academic.semesters.at(-1).id; openView('semester');
    });
}
function semesterDetail(root, term) {
  const selected = term.subjects.find(row => row.id === currentSubject);
  root.append(button(selected ? 'Back to semester' : 'All semesters', () => {
    if (selected) currentSubject = null; else currentSemester = null;
    openView('semester');
  }, 'quiet'));
  if (selected) { subjectPage(root, term, selected); return; }
  root.append(make('h2', term.title), make('p', [term.university, term.programme, term.term].filter(Boolean).join(' · ')),
    button('Edit semester', () => semesterDialog(term)), button(term.archived ? 'Restore semester' : 'Archive semester', async () => {
      await update('semester-archive', { id: term.id, archived: !term.archived }); openView('semester');
    }), make('h2', 'Weekly timetable'),
    button('Import timetable file', async () => {
      const file = await action('timetable-pick'); if (!file) return;
      if (file.truncated) throw Error('This timetable is too long to import fully.');
      await timetableReview(term, file.text, file.name);
    }, 'primary'),
    button('Enter timetable manually', () => {
      const draftCsv = area('Subject,Code,Day,Start,End,Faculty,Room,Type,Batch,Elective\n', 45000, 9);
      modal('Enter weekly timetable', field('Timetable CSV', draftCsv), button('Review timetable', () => timetableReview(term, draftCsv.value, 'manual.csv'), 'primary'));
    }),
    button('Review a weekly study plan', () => {
      const minutes = input('30', 'number'); minutes.min = '5'; minutes.max = '120';
      const plan = make('section');
      const start = input('17:00','time'), end = input('21:00','time');
      modal('Weekly study plan', make('p', 'Choose a daily window. Classes, holidays and exam days are excluded.'),
        field('Earliest start',start), field('Finish by',end),
        field('Available minutes per day', minutes), button('Calculate plan', async () => {
          const slots = await action('semester-plan', { id: term.id, minutes: Number(minutes.value), window:{start:start.value,end:end.value} });
          plan.replaceChildren(...(slots.length ? slots.map(item => make('p', item.day + ' ' + item.time + ' · ' + item.minutes + ' min · ' + item.title + ' · ' + item.reason)) :
            [make('p', 'No eligible lessons or open study windows this week.')]));
        }, 'primary'), plan);
    }));
  if (term.versions.length) root.append(make('p', term.versions.length + ' saved timetable revisions', 'muted'));
  if (term.versions.length > 1) root.append(button('Review timetable versions', () => {
    const revisions = make('section');
    for (const version of term.versions) revisions.append(make('p', new Date(version.saved).toLocaleString() + ' · ' + version.entries.length + ' entries'),
      button('Review this revision', () => {
        const quote = value => '"' + String(value ?? '').replaceAll('"', '""') + '"';
        const keys = ['subject', 'code', 'day', 'start', 'end', 'faculty', 'room', 'type', 'batch', 'elective'];
        const csv = keys.join(',') + '\n' + version.entries.map(row => keys.map(key => quote(row[key])).join(',')).join('\n');
        return timetableReview(term, csv, 'revision.csv');
      }));
    modal('Timetable versions', revisions);
  }));
  for (const row of term.timetable) root.append(make('p', row.day + ' ' + row.start + '–' + row.end + ' · ' +
    [row.subject, row.type, row.room, row.batch].filter(Boolean).join(' · ')));
  root.append(make('h2', 'Subjects'));
  if (!term.subjects.length) root.append(make('p', 'Approve a timetable to create subject workspaces.', 'muted'));
  else root.append(make('p', 'Pip · ' + term.subjects.filter(row => !row.policies.length).length + ' of ' + term.subjects.length +
    ' subjects still need a course policy.', 'muted'));
  for (const row of term.subjects) root.append(button(row.name, () => { currentSubject = row.id; openView('semester'); }),
    make('span', row.policies.length ? 'Course policy approved' : 'Course policy needed', 'muted'));
  root.append(make('h2', 'Academic calendar'), button('Add exam, assignment or holiday', () => {
    const title = input(), date = input('', 'date'), kind = select(['Exam', 'Assignment', 'Holiday'], 'Exam');
    const subject = select([['', 'Entire semester'], ...term.subjects.map(row => [row.id, row.name])], '');
    modal('Add calendar item', field('Title', title), field('Date', date), field('Kind', kind), field('Subject', subject),
      button('Save calendar item', async () => {
        await update('semester-deadline', { id: term.id, title: title.value, date: date.value, kind: kind.value, subjectId: subject.value });
        $('dialog').close(); openView('semester');
      }, 'primary'));
  }));
  if (term.subjects.some(row => row.code)) root.append(button('Import examination notice', () => examNoticeDialog(term)));
  for (const row of [...term.deadlines].sort((a, b) => a.date.localeCompare(b.date))) root.append(make('p', row.date + ' · ' + row.kind + ' · ' + row.title),
    ...(row.evidence ? [make('p', row.evidence.location + ' · ' + row.evidence.quote, 'muted')] : []),
    ...(row.previous?.length ? [make('p', 'Superseded dates · ' + row.previous.map(item=>item.date).join(', '), 'muted')] : []),
    button('Remove ' + row.title, () => confirmAction('Remove calendar item?', row.title, 'Remove item', async () => {
      await update('semester-deadline-delete', { id: term.id, deadlineId: row.id }); openView('semester');
    })));
}
function examNoticeDialog(term) {
  const eligible = term.subjects.filter(row=>row.code);
  const subject = select(eligible.map(row=>[row.id, `${row.code} · ${row.name}`]),eligible[0].id);
  modal('Import examination notice', field('Subject',subject), button('Choose local notice', async () => {
    const preview = await action('exam-notice-preview', { id:term.id, subjectId:subject.value });
    if (!preview) return;
    const options = make('section');
    for (const [index, row] of preview.dates.entries()) {
      options.append(make('p', [row.date,row.time && row.time+' local time',row.location].filter(Boolean).join(' · ')),
        make('blockquote',row.quote),button(`Review ${row.date}`,()=>{
          const existing=preview.current.find(item=>row.supersedes&&
            (row.supersedes===item.evidence?.notice||item.noticeIds?.includes(row.supersedes)||
              item.previous?.some(previous=>previous.evidence?.notice===row.supersedes)));
          const otherDates=preview.current.map(item=>item.date).join(', ');
          modal('Approve examination date', make('p', `${preview.subjectName} · ${row.date}`),make('p',row.location),make('blockquote',row.quote),
            ...(existing ? [make('p', `This correction replaces the approved ${existing.date} examination date.`)] :
              otherDates ? [make('p', `Other dates already saved for this subject: ${otherDates}. This adds a separate examination.`)] : []),
            button(existing?'Confirm corrected examination date':'Confirm examination date',async()=>{
              await update('exam-notice-approve',{key:preview.key,index,approved:true,replace:Boolean(existing)});
              $('dialog').close();openView('semester');
            },'primary'));
        }));
    }
    modal('Review examination notice', make('p','Confirm a date before it changes the academic calendar.'), options);
  },'primary'));
}
async function timetableReview(term, value, name) {
  const draftCsv = area(value, 45000, 12), output = make('section');
  const check = make('input'); check.type = 'checkbox';
  const approve = button('Approve timetable and subjects', async () => {
    const preview = await action('timetable-preview', { text: draftCsv.value, name });
    await update('timetable-approve', { id: term.id, rows: preview.rows, approve: true, acceptConflicts: check.checked });
    $('dialog').close(); openView('semester');
  }, 'primary');
  async function refresh() {
    approve.disabled = true;
    const preview = await action('timetable-preview', { text: draftCsv.value, name });
    output.replaceChildren(...preview.rows.map(row => make('p', row.subject + ' · ' + row.day + ' ' + row.start + '–' + row.end + ' · ' + row.confidence)));
    if (preview.conflicts.length) output.prepend(make('p', 'Timetable clashes at rows ' + preview.conflicts.map(pair => pair.join(' and ')).join(', ')));
    approve.disabled = false;
  }
  draftCsv.oninput = () => { approve.disabled = true; };
  modal('Review imported timetable', ...( /\.pdf$/i.test(name) ? [make('p', 'PDF extraction recognizes weekday and time on the same line. Check that the preview includes every lecture you intend to import.')] : []),
    field('Editable timetable data', draftCsv), button('Refresh extraction preview', refresh),
    output, field('Accept timetable clashes', check), approve);
  await refresh();
}
function subjectPage(root, term, subject) {
  root.append(make('h2', subject.name), make('p', subject.code), make('h3', 'Course policies'),
    button('Import course policy', async () => {
      const preview = await action('policy-preview', { semesterId: term.id, subjectId: subject.id });
      if (!preview) return;
      const review = make('section');
      if (preview.truncated) review.append(make('p', 'Only the supported initial portion of the document was extracted.'));
      if (!preview.fields.length) review.append(make('p', 'No labeled academic fields were recognized. Check and reformat the source before importing.'));
      const controls = preview.fields.map((row, index) => {
        const use = make('input'); use.type = 'checkbox'; use.checked = true;
        const value = area(row.value, 2500);
        review.append(make('h3', row.key), make('p', preview.document.name + ' · ' + row.location + ' · Review required'),
          field('Apply ' + row.key, use), field('Extracted ' + row.key, value));
        return { use, value, index };
      });
      modal('Review course policy', review, ...(controls.length ? [button('Approve selected policy fields', async () => {
        await update('policy-approve', { key: preview.key, approve: true,
          edits: controls.filter(row => row.use.checked).map(row => ({ index: row.index, value: row.value.value })) });
        $('dialog').close(); openView('semester');
      }, 'primary')] : []));
    }, 'primary'));
  for (const policy of subject.policies.slice(0, 1)) {
    root.append(make('p', policy.document.name));
    for (const row of policy.fields) root.append(make('h4', row.key), make('p', row.value),
      make('small', row.location + ' · ' + row.confidence, 'muted'));
    const syllabus = policy.fields.filter(row => row.key === 'modules').map(row => row.value).join('\n');
    if (syllabus) root.append(button('Use approved outline in Planner', () => {
      draft = hostedDraft = null;
      planning = { ...freshPlan(), topic: subject.name, syllabus, syllabusName: policy.document.name,
        academicSubject: { semesterId: term.id, subjectId: subject.id } };
      openView('planner');
    }));
    root.append(button('Create companion course with public sources', () => {
      draft = hostedDraft = null; planning = { ...freshPlan(), topic: subject.name,
        academicSubject: { semesterId: term.id, subjectId: subject.id } };
      openView('planner');
    }));
  }
  root.append(make('h3', 'Reference textbooks'));
  const editBook = book => editFields(book ? 'Edit textbook record' : 'Add textbook record', {
    title: 'Title', authors: 'Authors', edition: 'Edition', year: 'Publication year', publisher: 'Publisher', isbn: 'ISBN',
    officialUrl: 'Publisher link', openUrl: 'Open-access link', classification: 'Primary or supplementary',
    pages: 'Page references', mapping: 'Chapter-to-syllabus mapping', progress: 'Percent read', bookmark: 'Bookmark', notes: 'Reading notes',
  }, book ? { ...book, progress: String(book.progress || '') } : {}, 'Save textbook record', async values => {
    await update('textbook-edit', { ...values, semesterId: term.id, subjectId: subject.id, bookId: book?.id });
    openView('semester');
  });
  root.append(button('Add reference textbook', () => editBook()));
  for (const book of subject.books) root.append(make('h4', book.title), make('p', book.classification + ' · ' +
    [book.provenance?.document.name, book.provenance?.location].filter(Boolean).join(' · ')),
  button('Edit ' + book.title, () => editBook(book)),
  button(book.reference ? 'Replace local reference' : 'Link authorized local reference', async () => {
    await update('textbook-link', { semesterId: term.id, subjectId: subject.id, bookId: book.id }); openView('semester');
  }), ...(book.reference ? [make('p', book.reference.name + (book.reference.truncated ? ' · partial text indexed' : ' · text indexed locally')),
    button('Unlink ' + book.title, () => confirmAction('Remove indexed reference text?', book.reference.name, 'Unlink reference', async () => {
      await update('textbook-unlink', { semesterId: term.id, subjectId: subject.id, bookId: book.id }); openView('semester');
    }))] : []));
}
function memoryDialog() {
  const store = data.academic;
  const section = make('section'), query = input('', 'search', 120), results = make('div');
  section.append(make('p', 'Search approved policies, reference text and learner-approved memories on this device.'), field('Search local academic memory', query),
    button('Search locally', async () => {
      const matches = await action('academic-search', { query: query.value });
      results.replaceChildren(...(matches.length ? matches.map(row => make('p', row.title + ' · ' + row.source + ' · ' + row.value)) : [make('p', 'No local matches.')]));
    }), results,
    button(store?.disabledMemory ? 'Enable local memory search' : 'Disable local memory search', async () => {
      await update('memory-toggle', { disabled: !store?.disabledMemory }); memoryDialog();
    }), button('Export approved memories', () => action('memory-export')));
  const edit = row => editFields('Edit approved memory', { title: 'Title', value: 'Memory' }, row || {}, 'Save memory', async fields => {
    await update('memory-save', { ...fields, id: row?.id, enabled: row?.enabled });
  });
  section.append(button('Add approved memory', () => edit()));
  for (const row of store?.memories || []) section.append(make('h3', row.title), make('p', row.value),
    button('Edit memory', () => edit(row)), button(row.enabled ? 'Disable memory' : 'Enable memory', async () => {
      await update('memory-save', { ...row, enabled: !row.enabled }); memoryDialog();
    }), button('Delete memory', async () => { await update('memory-remove', { id: row.id }); memoryDialog(); }));
  modal('Academic memory', section);
}
// Round-robin across courses so one large backlog cannot hide every other subject.
function reviewQueue(courses) {
  const now = Date.now();
  const groups = courses.map(course => rows(course).flatMap(lesson => {
    const progress = course.progress[lesson.id];
    const missed = progress?.attempts?.at(-1)?.correct === false;
    const due = progress?.complete && progress.reviewAt && progress.reviewAt <= now;
    return missed || due ? [{ course, lesson, missed, dueAt: progress.reviewAt || now }] : [];
  }).sort((a,b)=>Number(b.missed)-Number(a.missed) || a.dueAt-b.dueAt)).filter(group=>group.length);
  const pool = [];
  for (let i=0; pool.length<8 && groups.some(group=>group[i]); i++) {
    for (const group of groups) if (group[i] && pool.length<8) pool.push(group[i]);
  }
  return pool;
}
function sessionEditor(mode, current) {
  const titles = { 'one-time': 'One-time learning', revision: 'Quick revision', exam: 'Exam preparation' };
  if (mode === 'focus') { focusDialog(); return; }
  const topic = input(current?.title || '', 'text', 120), minutes = input(String(current?.minutes || 20), 'number');
  minutes.min = '1'; minutes.max = '180';
  const note = area(current?.notes || '', 4000, 5);
  const content = make('section');
  if (mode === 'revision' || mode === 'exam') {
    const pool = reviewQueue(data.courses);
    if (pool.length) content.append(make('h3', 'Review from your learning history'));
    else content.append(make('p', 'Missed checkpoints and due lessons will appear here as you study.', 'muted'));
    for (const { course, lesson, missed } of pool) content.append(button(course.title + " · " + lesson.title + (missed ? " · Missed checkpoint" : " · Due"), async () => {
      await update('navigate', { courseId: course.id, lessonId: lesson.id }); $('dialog').close(); openView('workspace');
    }));
  }
  const save = async (complete, ask) => {
    if (!topic.value.trim()) { topic.focus(); throw Error('Enter a study topic.'); }
    if (!minutes.value || !minutes.checkValidity()) { minutes.focus(); throw Error('Enter 1 to 180 whole minutes.'); }
    await update('session-save', { id: current?.id, mode, title: topic.value, minutes: Number(minutes.value), notes: note.value, complete });
    $('dialog').close();
    if (ask) {
      await newChat(false);
      $('question').value = mode === 'revision' ? 'Help me revise ' + topic.value : 'Explain ' + topic.value + ' with one example and a checkpoint.';
      $('question').focus();
    } else openView('sessions');
  };
  modal(titles[mode], field('Study topic', topic), field('Minutes', minutes), content, field('Session notes', note),
    button('Save session and ask Pip', () => save(false, true), 'primary'),
    button('Save for later', () => save(false, false)), button('Record completed session', () => save(true, false)));
}
for (const event of ['keydown', 'pointerdown', 'wheel', 'focusin']) {
  document.addEventListener(event, () => { lastActivity = Date.now(); }, { passive: true });
}
function focusDialog() {
  if (focus) { showFocus(); return; }
  const currentLesson = activeLesson(), course = activeCourse();
  const last = currentLesson && course.progress[currentLesson.id]?.attempts?.at(-1);
  const retry = last?.correct === false;
  const suggested = currentLesson ? Math.min(course.minutes, retry ? 15 : currentLesson.minutes) : 25;
  const title = input(currentLesson?.title || 'Independent study', 'text', 120), minutes = input(String(suggested), 'number');
  const guidance = retry ? 'Revisit the missed checkpoint. Explain the key idea from memory before checking the lesson.'
    : currentLesson ? 'This suggestion fits the lesson and your daily course budget.' : 'Choose one goal for this session.';
  const goal = data.academic?.learner?.goals;
  const advice = make('p', guidance + (goal ? ' Your goal · ' + goal : ''), 'muted');
  minutes.min = '1'; minutes.max = '180';
  const breaks = input('5', 'number'); breaks.min = '0'; breaks.max = '60';
  const idle = select([['30', '30 seconds'], ['60', '1 minute'], ['120', '2 minutes'], ['300', '5 minutes']], '120');
  const readingMode = make('input'); readingMode.type = 'checkbox'; readingMode.checked = !!activeLesson();
  modal('Start a focus session', advice, field('Study topic', title), field('Focus minutes', minutes), field('Optional break minutes', breaks),
    field('Pause after inactivity', idle), field('Show lesson in the focus reader', readingMode),
    button('Start focus', async () => {
      if (!title.value.trim() || !minutes.checkValidity() || !breaks.checkValidity() || !minutes.value || !breaks.value) throw Error('Enter a title and supported durations.');
      await action('focus-start');
      const lesson = readingMode.checked ? activeLesson() : null;
      focus = { title: title.value, minutes: Number(minutes.value), breakMinutes: Number(breaks.value),
        idle: Number(idle.value), lesson, seconds: 0, paused: false };
      lastActivity = Date.now(); showFocus();
      focusTimer = setInterval(() => run(tickFocus), 1000);
    }, 'primary'));
}
async function tickFocus() {
  const current = focus;
  if (!current) return;
  const active = !current.paused && document.hasFocus() && Date.now() - lastActivity < current.idle * 1000;
  const seconds = await action('focus-tick', { active });
  if (current !== focus) return;
  current.seconds = seconds;
  const remaining = Math.max(0, current.minutes * 60 - seconds);
  if ($('focus-clock')) $('focus-clock').textContent = Math.floor(remaining / 60) + ':' + String(remaining % 60).padStart(2, '0') +
    ' · ' + (active ? 'Studying' : 'Paused');
  if (!remaining && !current.ending) await endFocus(true);
}
async function endFocus(complete) {
  const current = focus;
  if (!current || current.ending) return;
  current.ending = true;
  try { await update('session-save', { mode: 'focus', title: current.title, minutes: current.minutes, complete }); }
  catch (error) { current.ending = false; throw error; }
  clearInterval(focusTimer); focus = null;
  if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
  $('dialog').close(); openView('sessions');
  if (complete && current.breakMinutes) modal('Focus session complete', make('p', 'Take a ' + current.breakMinutes + '-minute break before continuing.'));
}
function showFocus() {
  const current = focus, clock = make('p'); clock.id = 'focus-clock';
  const reader = make('article');
  if (current.lesson) { reader.append(make('h3', current.lesson.title)); renderProse(reader, current.lesson.body); }
  const pause = button(current.paused ? 'Resume focus' : 'Pause focus', () => {
    current.paused = !current.paused; lastActivity = Date.now(); pause.textContent = current.paused ? 'Resume focus' : 'Pause focus'; return tickFocus();
  });
  modal(current.title, clock, reader, pause, button('Full screen', () => document.fullscreenElement ?
    document.exitFullscreen() : $('dialog').requestFullscreen()), button('End and save session', () => endFocus(false), 'primary'));
  run(tickFocus);
}
$('dialog').addEventListener('close', () => {
  if (!focus || $('dialog').open || focus.ending) return;
  focus.paused = true;
  if (view === 'sessions') openView('sessions');
});
function sessionsPage(root) {
  root.append(button(focus ? 'Open active focus session' : 'Start focus', focusDialog, 'primary'),
    button('One-time learning', () => sessionEditor('one-time')), button('Quick revision', () => sessionEditor('revision')),
    button('Exam preparation', () => sessionEditor('exam')), button('Full course', () => openView('planner')),
    button('Conversation', () => newChat(false)));
  const records = data.academic?.sessions || [], now = new Date(), midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const daily = records.filter(row => row.mode === 'focus' && row.updated >= midnight).reduce((sum, row) => sum + row.seconds, 0);
  const weekly = records.filter(row => row.mode === 'focus' && row.updated >= midnight - 6 * 86400000).reduce((sum, row) => sum + row.seconds, 0);
  root.append(make('h2', 'Session history'), make('p', Math.floor(daily / 60) + ' active focus minutes today · ' +
    Math.floor(weekly / 60) + ' in the last seven days', 'muted'));
  if (!records.length) root.append(make('p', 'Saved study sessions appear here.'));
  for (const row of records) {
    const section = make('section', undefined, 'list-row');
    const label = row.mode === 'focus' ? row.seconds + ' active seconds' : row.minutes + ' planned minutes';
    section.append(make('h3', row.title), make('p', label + (row.complete ? ' · Complete' : ' · Saved')));
    if (row.mode !== 'focus') section.append(button('Resume ' + row.title, () => sessionEditor(row.mode, row)),
      button('Turn into a course', () => {
        planning = { ...freshPlan(), topic: row.title }; draft = hostedDraft = null; openView('planner');
      }));
    section.append(button('Delete session', () => confirmAction('Delete this session?', row.title, 'Delete session', async () => {
      await update('session-delete', { id: row.id }); openView('sessions');
    })));
    root.append(section);
  }
}
function settingsPage(root) {
  root.append(make('h2', 'About'), button('About StudyPilot', async () => {
    const info = await action('build-info');
    const result = make('div');
    const check = button('Check for Updates', async () => {
      check.disabled = true;
      result.replaceChildren(make('p', 'Checking GitHub releases…'));
      try {
        const status = await action('release-check');
        if (!status.release) {
          result.replaceChildren(make('p', 'Could not check releases. Try again or open GitHub releases.'),
            button('Open GitHub releases', () => action('release-open')));
        } else if (!status.newer) {
          result.replaceChildren(make('p', 'Latest compatible stable release · ' + status.release.version));
        } else {
          result.replaceChildren(make('p', 'Available · ' + status.release.version + ' · ' + status.release.platform),
            make('p', 'Download the ZIP, compare its SHA-256 checksum, exit StudyPilot, and extract the new version into a separate folder. Open StudyPilot.exe from that folder to use your existing profiles.'),
            button('Download Windows update', () => action('release-open')));
          if (status.release.checksum) result.append(button('View SHA-256 checksum', () => action('release-open', { kind: 'checksum' })));
        }
      } finally { check.disabled = false; }
    });
    modal('About StudyPilot', make('p', 'Version ' + (info.version || 'development')),
      make('p', 'Source commit · ' + (info.source || 'Development checkout')),
      ...(info.tag ? [make('p', 'Release · ' + info.tag)] : []), check, result);
  }));
  root.append(make('h2', 'Learner profile'), button('Edit learner profile', learnerDialog), button('Academic memory', memoryDialog));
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
  root.append(wardrobe, make('h2', 'Hosted AI'),
    button('Manage Pip connection', connectionDialog),
    make('h2', 'This device'),
    make('p', 'The passphrase unlocks encrypted course and chat storage on this device. Keep it somewhere safe. StudyPilot cannot reset it. Your original documents and exported files stay outside this profile.', 'muted'),
    button('Lock this profile', () => $('lock').click()));
}
function showWorking(value) {
  working = value; $('send').disabled = value; $('stop').hidden = !value || !gatewayOperation;
  $('chat-new').disabled = value; $('retry').hidden = value || !retryInput;
}
async function sendQuestion(prepared) {
  if (working) return;
  const mode = !!prepared.envelope, thisProfile = profile;
  retryInput = null;
  if (mode) gatewayOperation = prepared.envelope.requestId;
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
    const result = mode ? await study.gateway(prepared.envelope, { threadId: prepared.threadId }) : null;
    if (mode && result.type === 'failure') {
      if (result.data.code === 'unauthorized') { connected = false; offlineHelp = true; }
      gatewayStatus = gatewayLabels[result.data.code] ? result.data.code : result.data.code === 'cancelled' ? 'connected' : 'incomplete';
      renderGatewayStatus();
      throw Error(result.data.message);
    }
    if (mode) { gatewayStatus = 'connected'; renderGatewayStatus(); }
    const next = mode ? result.profileState : await study.ask(prepared);
    if (profile !== thisProfile || !next) return;
    data = next;
    refreshShelf();
    if($('question').value.trim()===prepared.question)$('question').value = '';
    passage = '';
    $('chat-status').textContent = '';
    emotion('happy');
    renderChat();
  } catch (error) {
    if (profile !== thisProfile) return;
    retryInput = prepared.question;
    if (mode && gatewayStatus === 'connected' && !/cancelled/i.test(error.message)) {
      gatewayStatus = 'incomplete'; renderGatewayStatus();
    }
    $('chat-status').textContent = error.message.replace(/^Error invoking remote method '[^']+': Error: /, '');
    if (!mode || !stream?.textContent) renderChat();
    else stream.setAttribute('aria-label', 'Incomplete reply. This response was not saved.');
    emotion('concerned');
  } finally {
    if (profile === thisProfile) { gatewayOperation = null; stream = null; showWorking(false); }
  }
}
study.onGatewayEvent(event => {
  if (event.requestId !== gatewayOperation || event.type !== 'chat_delta') return;
  if (!stream) return;
  const transcript = $('transcript');
  const follow = transcript.scrollHeight - transcript.scrollTop - transcript.clientHeight < 70;
  stream.textContent += event.data.text;
  if (follow) transcript.scrollTop = transcript.scrollHeight;
});
async function prepareQuestion(route = true) {
  if (working) return;
  const question = $('question').value.trim();
  if (!question) return;
  const courseRequest = visuals.interpretStudyRequest(question);
  if (route && view === 'workspace' && courseRequest.explicit && courseRequest.type === 'generate_quiz' && !courseRequest.additionalIntents && activeLesson()?.quiz &&
      /\b(?:just studied|this lesson|this material)\b/i.test(question)) {
    const checkpoint = $('article').querySelector('.quiz');
    if (checkpoint) {
      $('question').value = '';
      checkpoint.scrollIntoView({block:'center'});
      checkpoint.querySelector('input:not(:disabled), button')?.focus();
      return;
    }
  }
  if (route && view === 'conversation' && courseRequest.type === 'create_course' && !courseRequest.codeLike) {
    if (courseRequest.needsClarification) throw Error('Which subject should the course cover? Use its full name.');
    const topic = courseRequest.topic.slice(0, 100);
    const open = () => {
      const focused = /\b(?:especially|focusing on|focus on|with emphasis on)\b/i.test(topic);
      planning = { ...freshPlan(), topic, goal: question.slice(0, 300),
        syllabus: focused && !connected ? visuals.starterTopics(topic) : '' };
      draft = null;
      $('question').value = '';
      openView('planner');
    };
    if (courseRequest.confirmCourseRoute) {
      const owner = profile;
      const choices = make('div', undefined, 'actions');
      choices.append(button('Continue as chat', () => {
        $('dialog').close();
        if (profile === owner && $('question').value.trim() === question) return prepareQuestion(false);
      }), button('Open course planner', () => {
        $('dialog').close();
        if (profile === owner && $('question').value.trim() === question) open();
      }, 'primary'));
      modal('Plan a course?', make('p', topic), choices);
    } else {
      open();
    }
    return;
  }
  if (!connected && !offlineHelp) { connectionDialog(); return; }
  if (activeChat()?.archived) throw Error('Unarchive this chat before continuing it, or start a new one.');
  if (!activeChat()) await update('thread-new', {
    courseId: view === 'workspace' ? activeCourse()?.id : null,
    lessonId: view === 'workspace' ? activeLesson()?.id : null,
  });
  const input = { question, threadId: activeChat().id, selection: passage,
    lessonId: lessonContext && view === 'workspace' ? activeLesson()?.id : null };
  if (offlineHelp) { await sendQuestion(input); return; }
  const history = activeChat().turns;
  const turns = [];
  for (let i = history.length - 2; i >= 0 && turns.length < 4; i -= 2) {
    const pair = history.slice(i, i + 2);
    if (pair.some(turn => !turn.publicOnly)) break;
    turns.unshift(...pair.map(turn => ({ role: turn.role, text: turn.text.slice(0, 480) })));
  }
  const lesson = view === 'workspace' && lessonContext ? activeLesson() : null, course = activeCourse();
  const refs = lesson && course.gatewayEvidence?.[lesson.id];
  const sourceUrls = [...new Set([...(refs || []).map(row => row.url),
    ...(lesson?.sources || []).map(key => registry[key]?.url).filter(Boolean)])].slice(0, 3);
  const reviewed = { question, ...(sourceUrls.length ? { sourceUrls, topic: course.title.slice(0, 180) } : {}),
    ...(turns.length ? { conversation: { version: 1, turns } } : {}) };
  const envelope = { version: 1, requestId: crypto.randomUUID(), type: 'chat', publicOnly: true, input: reviewed };
  const allowed = make('input'); allowed.type = 'checkbox';
  const check = make('label', undefined, 'choice');
  check.append(allowed, make('span', 'This request contains only public study material.'));
  const send = button('Send this text', async () => {
      $('dialog').close(); await sendQuestion({ question, threadId: input.threadId, envelope });
  }, 'primary');
  send.disabled = true;
  allowed.onchange = () => { send.disabled = !allowed.checked; };
  const form = make('form'); send.type = 'submit'; const submit = send.onclick; send.onclick = null;
  form.onsubmit = event => { event.preventDefault(); if (allowed.checked) submit(); };
  form.append(check, send);
  modal('Review before sending', make('p', 'Only the public question and any context shown below will be sent. Selected passages and private local data stay on this device.'),
    make('pre', JSON.stringify(reviewed, null, 2)), form);
}
$('composer').onsubmit = event => { event.preventDefault(); run(prepareQuestion); };
$('question').onkeydown = event => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); $('composer').requestSubmit(); }
};
$('stop').onclick = () => run(() => gatewayOperation ? study.stopGateway() : study.stop());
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
