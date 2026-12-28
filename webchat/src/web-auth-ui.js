import {learningMemoryRoles, memorySourceLabels} from './memory-permissions.js';
import {selectLearner,signOut,legacyExport} from './learner.js';
import {cacheLearnerContext, learnerContextKey} from './learner-context.js';
import { endGuest, guestSession, startGuest } from './guest-session.js';

const $ = id => document.getElementById(id);
const query = new URL(location.href).searchParams;
const panel = $('auth-form-panel'), account = $('auth-account-panel');
const statusWrap = $('auth-status-wrap'), notice = $('auth-message');
const form = $('auth-email-form'), retry = $('auth-retry');
const guest = $('auth-guest'), tabs = $('auth-mode-tabs');
const tabSignin = $('auth-tab-signin'), tabSignup = $('auth-tab-signup');
const nameInput = $('auth-name'), emailInput = $('auth-email'), pwInput = $('auth-password');
const nameErr = $('auth-name-error'), emailErr = $('auth-email-error'), pwErr = $('auth-password-error');
const pwStrength = $('auth-pw-strength'), pwStrengthText = $('auth-pw-strength-text');

let register = false, user = null, busy = false;
const errors = {
  expired: 'The sign-in attempt expired. Start again.',
  cancelled: 'Google sign-in was cancelled. Try again or sign in with email.',
  unavailable: 'Could not reach the sign-in service. Try again.',
  session: 'Your session expired. Sign in again.',
  guest: 'Your two-hour guest session has ended. Sign in or create an account to continue.',
};

function message(value, error = false) {
  notice.textContent = value;
  notice.toggleAttribute('data-error', error);
  statusWrap.classList.toggle('is-quiet', !value && retry.hidden);
}

function setFieldError(input, node, text) {
  node.textContent = text;
  node.hidden = !text;
  input.toggleAttribute('aria-invalid', Boolean(text));
}

function passwordScore(value) {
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

function updateStrength() {
  if (!register) return;
  const { level, label } = passwordScore(pwInput.value);
  pwStrength.dataset.level = String(level);
  pwStrengthText.textContent = label;
}

function validateName() {
  if (!register) { setFieldError(nameInput, nameErr, ''); return true; }
  const ok = Boolean(nameInput.value.trim());
  setFieldError(nameInput, nameErr, ok ? '' : 'Enter your name to create an account.');
  return ok;
}
function validateEmail() {
  const value = emailInput.value.trim();
  const ok = value.length > 0 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  setFieldError(emailInput, emailErr, ok ? '' : 'Enter a valid email address.');
  return ok;
}
function validatePassword() {
  const ok = pwInput.value.length >= 8;
  setFieldError(pwInput, pwErr, ok ? '' : 'Use at least 8 characters.');
  return ok;
}

nameInput.addEventListener('blur', () => { if (nameInput.value) validateName(); });
emailInput.addEventListener('blur', () => { if (emailInput.value) validateEmail(); });
pwInput.addEventListener('blur', () => { if (pwInput.value && register) validatePassword(); });
nameInput.addEventListener('input', () => { if (!nameErr.hidden) validateName(); });
emailInput.addEventListener('input', () => { if (!emailErr.hidden) validateEmail(); });
pwInput.addEventListener('input', () => { updateStrength(); if (!pwErr.hidden) validatePassword(); });

function setMode(nextRegister) {
  register = nextRegister;
  tabSignin.setAttribute('aria-selected', String(!register));
  tabSignup.setAttribute('aria-selected', String(register));
  $('auth-name-label').hidden = !register;
  nameInput.required = register;
  pwInput.autocomplete = register ? 'new-password' : 'current-password';
  pwInput.placeholder = register ? 'Minimum 8 characters' : 'Enter your password';
  $('auth-submit').textContent = register ? 'Create account' : 'Sign in with email';
  $('auth-toggle').textContent = register ? 'Use an existing account' : 'Create an account';
  $('auth-password-hint').hidden = !register;
  pwStrength.hidden = !register;
  $('auth-toggle-prefix').textContent = register ? 'Already have an account?' : 'New to StudyPilot?';
  $('auth-subtitle').textContent = register
    ? 'Create a free account to keep your courses and progress.'
    : 'Continue your courses, daily plans, and Pip sessions.';
  $('auth-heading').textContent = register ? 'Create your account' : 'Sign in to StudyPilot';
  setFieldError(nameInput, nameErr, '');
  setFieldError(emailInput, emailErr, '');
  setFieldError(pwInput, pwErr, '');
  updateStrength();
  if (!notice.hasAttribute('data-error')) message('');
}

async function call(action, body) {
  const response = await fetch('/api/web-auth?action=' + action, {
    method: body ? 'POST' : 'GET', ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(9000), cache: 'no-store',
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw Error(result?.error || 'Sign-in is unavailable. Try again.');
  return result;
}

async function openWorkspace() {
  if (!user?.id) return;
  const owner = user.id;
  await selectLearner(owner);
  sessionStorage.removeItem(learnerContextKey);
  const synced = await call('learner', { operation:'read', expectedAccount:owner }).catch(() => null);
  if (user?.id !== owner) return;
  if (synced) cacheLearnerContext('account-'+encodeURIComponent(owner), synced);
  sessionStorage.setItem('studypilot-hosted-workspace', '1');
  endGuest(localStorage);
  location.replace('/study.html');
}

/* ---------- Theme sync (matches landing page SquishSwitch preference) ---------- */
const THEME_KEY = 'studypilot-theme';
const lightQuery = matchMedia('(prefers-color-scheme: light)');
function getStoredTheme() {
  try {
    const val = localStorage.getItem(THEME_KEY);
    return val === 'light' || val === 'dark' ? val : null;
  } catch { return null; }
}
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'light' ? '#f8f7f4' : '#08090a');
}
applyTheme(getStoredTheme() ?? (lightQuery.matches ? 'light' : 'dark'));
lightQuery.addEventListener('change', event => {
  if (!getStoredTheme()) applyTheme(event.matches ? 'light' : 'dark');
});
const themeBtn = $('auth-theme-btn');
if (themeBtn) {
  themeBtn.onclick = () => {
    const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    applyTheme(next);
    try { localStorage.setItem(THEME_KEY, next); } catch {}
  };
}

const pwToggle = $('auth-pw-toggle');
if (pwToggle && pwInput) {
  pwToggle.onclick = () => {
    const show = pwInput.type === 'password';
    pwInput.type = show ? 'text' : 'password';
    pwToggle.setAttribute('aria-pressed', String(show));
    pwToggle.setAttribute('aria-label', show ? 'Hide input' : 'Reveal input');
    pwToggle.setAttribute('title', show ? 'Hide password' : 'Show password');
  };
}

function showGuestOption() {
  const { status } = guestSession(localStorage);
  guest.hidden = $('auth-guest-detail').hidden = status === 'expired';
  guest.textContent = status === 'active' ? 'Resume guest session' : 'Continue as guest';
  return status;
}

async function check() {
  const session = await call('session');
  if (!session.user) {
    if(sessionStorage.getItem('studypilot-hosted-workspace'))signOut();
    user = null; account.hidden = true; panel.hidden = false; tabs.hidden = false;
    $('auth-heading').textContent = register ? 'Create your account' : 'Sign in to StudyPilot';
    const guestStatus = showGuestOption();
    const error = errors[query.get('error')] || (guestStatus === 'expired' ? errors.guest : '');
    message(error, Boolean(error));
    return false;
  }
  user = session.user;

  const profile = localStorage.getItem('studypilot-learner:' + user.id);
  if (profile && query.get('account') !== '1') { await openWorkspace(); return true; }
  panel.hidden = true; tabs.hidden = true; account.hidden = false;
  $('auth-heading').textContent = profile ? 'Your StudyPilot account' : 'Set up your learning workspace';
  $('auth-display-name').value = user.name;
  $('auth-onboarding').hidden = Boolean(profile);
  $('auth-open-workspace').hidden = !profile;
  $('auth-account-name').textContent = profile || user.name;
  $('auth-account-avatar').textContent = (profile || user.name || 'S').trim().charAt(0).toUpperCase();
  $('auth-subtitle').textContent = profile
    ? 'Manage your session or jump back into StudyPilot.'
    : 'Choose a display name for your browser workspace.';
  message(profile ? '' : 'Your learner preferences are saved in this browser.');
  return true;
}

async function run(operation, onError) {
  if (busy) return;
  busy = true;
  const controls = [...document.querySelectorAll('main button')];
  for (const item of controls) item.disabled = true;
  try { await operation(); }
  catch (error) {
    message(error.name === 'TimeoutError' ? 'Sign-in took too long. Try again.' : error.message, true);
    onError?.();
  } finally {
    busy = false;
    for (const item of controls) item.disabled = false;
  }
}

const restore = () => run(async () => { retry.hidden = true; await check(); }, () => {
  panel.hidden = false; tabs.hidden = false; retry.hidden = false;
  if (showGuestOption() === 'expired') message(errors.guest + ' ' + notice.textContent, true);
});
retry.onclick = restore;
guest.onclick = () => run(async () => {
  if (startGuest(localStorage).status !== 'active') {
    showGuestOption();
    message(errors.guest, true);
    return;
  }
  await selectLearner(null);
  sessionStorage.removeItem('studypilot-hosted-workspace');
  location.replace('/study.html');
});
$('auth-google').onclick = () => run(async () => {
  message('Opening Google…');
  const { redirect } = await call('google', {});
  location.assign(redirect);
});
tabSignin.onclick = () => { if (register) setMode(false); };
tabSignup.onclick = () => { if (!register) setMode(true); };
$('auth-toggle').onclick = () => setMode(!register);

form.onsubmit = event => {
  event.preventDefault();
  const okName = validateName();
  const okEmail = validateEmail();
  const okPassword = validatePassword();
  if (!okName || !okEmail || !okPassword) {
    const firstInvalid = !okName ? nameInput : !okEmail ? emailInput : pwInput;
    firstInvalid.focus();
    return;
  }
  const submit = $('auth-submit');
  const originalLabel = submit.textContent;
  run(async () => {
    submit.textContent = register ? 'Creating account…' : 'Signing in…';
    try {
      await call(register ? 'signup' : 'signin', {
        email: emailInput.value.trim(), password: pwInput.value,
        ...(register ? { name: nameInput.value.trim() } : {}),
      });
      if (!await check()) message('Check your inbox for verification, then sign in.');
    } finally {
      pwInput.value = '';
      submit.textContent = originalLabel;
      updateStrength();
    }
  });
};
$('auth-onboarding').onsubmit = event => {
  event.preventDefault();
  if (!user) return;
  const name = $('auth-display-name').value.trim();
  if (!name) { message('Enter a name to continue.', true); return; }
  localStorage.setItem('studypilot-learner:' + user.id, name);
  run(openWorkspace);
};
$('auth-open-workspace').onclick = event => { event.preventDefault(); run(openWorkspace); };
$('auth-logout').onclick = () => run(async () => {
  await call('logout', {});
  signOut();
  sessionStorage.removeItem('studypilot-hosted-workspace');
  location.replace('/auth.html');
});
try{legacyExport(panel)}catch{}
restore();


const syncPanel = $('sync-panel');
const syncForm = $('sync-form');
const syncStatus = $('sync-status');
const memoryList = $('sync-memory-list');
let syncState, syncBusy = false;

function renderSync(record) {
  syncState = record;
  for (const name of ['name','university','degree','semester','language','goal','dailyMinutes']) {
    syncForm.elements[name].value = record.profile[name] || '';
  }
  syncForm.elements.topic.value = '';
  syncForm.elements.difficulty.value = '';
  syncForm.elements.approve.checked = false;
  memoryList.replaceChildren();
  for (const memory of record.memories) {
    const label = document.createElement('label');
    const keep = document.createElement('input');
    keep.type = 'checkbox';
    keep.checked = true;
    keep.name = 'keep-memory';
    label.append(keep, ' Keep ' + memory.topic + ' · ' + memory.value);
    const settings = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = 'Who can use ' + memory.topic + '?';
    const provenance = document.createElement('p');
    provenance.textContent = memorySourceLabels[memory.source] || 'Approved before source tracking was available';
    settings.append(summary, provenance);
    for (const [role, name] of Object.entries(learningMemoryRoles)) {
      const access = document.createElement('input');
      access.type = 'checkbox';
      access.dataset.memoryRole = role;
      access.checked = memory.roles?.includes(role) ?? true;
      const agent = document.createElement('label');
      agent.append(access, ' ' + name);
      settings.append(agent);
    }
    const row = document.createElement('div');
    row.append(label, settings);
    memoryList.append(row);
  }
  syncForm.hidden = false;
}

async function syncAction(payload) {
  if (syncBusy) return;
  syncBusy = true;
  const owner = user?.id;
  syncStatus.textContent = 'Checking your learning profile…';
  try {
    const record = await call('learner', { ...payload, expectedAccount:owner });
    if (user?.id !== owner) return;
    cacheLearnerContext('account-'+encodeURIComponent(owner),record);
    renderSync(record);
    syncStatus.textContent = payload.operation === 'save' ? 'Learning profile synchronized.' :
      payload.operation === 'clear' ? 'Synced learning profile cleared.' : 'Review what to sync across devices.';
  } catch (problem) {
    syncStatus.textContent = problem.message;
  } finally { syncBusy = false; }
}

syncPanel.addEventListener('toggle', () => {
  if (syncPanel.open && user) void syncAction({ operation:'read' });
});
syncForm.onsubmit = event => {
  event.preventDefault();
  if (!syncState || !syncForm.elements.approve.checked) return;
  const data = new FormData(syncForm);
  const profile = Object.fromEntries(['name','university','degree','semester','language','goal','dailyMinutes']
    .map(name => [name,String(data.get(name)||'').trim()]).filter(([,value]) => value));
  const memories = syncState.memories.flatMap((memory, index) => {
    const row = memoryList.children[index];
    if (!row.querySelector('[name="keep-memory"]').checked) return [];
    const roles = [...row.querySelectorAll('[data-memory-role]:checked')].map(input => input.dataset.memoryRole);
    if (!memory.roles && roles.length === Object.keys(learningMemoryRoles).length) return [memory];
    return [{...memory, roles}];
  });
  const topic = String(data.get('topic')||'').trim();
  const value = String(data.get('difficulty')||'').trim();
  if (Boolean(topic) !== Boolean(value)) { syncStatus.textContent = 'Enter both a topic and its learning difficulty.'; return; }
  if (topic) {
    const index = memories.findIndex(row => row.kind==='difficulty' && row.topic.toLowerCase()===topic.toLowerCase());
    const next = { ...memories[index], kind:'difficulty', topic, value, source:'profile' };
    if (index < 0) memories.push(next);
    else memories[index] = next;
  }
  void syncAction({operation:'save',approved:true,revision:syncState.revision,profile,memories});
};
$('sync-clear').onclick = () => {
  if (syncState?.revision && confirm('Clear the profile, approved memories and shared checkpoint snapshots from this account? Local course data stays on each device.')) {
    void syncAction({operation:'clear',revision:syncState.revision});
  }
};
