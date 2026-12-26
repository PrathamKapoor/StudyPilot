import { endGuest, guestSession, startGuest } from './guest-session.js';

const $ = id => document.getElementById(id);
const query = new URL(location.href).searchParams;
const panel = $('auth-form-panel'), account = $('auth-account-panel'), notice = $('auth-message');
const form = $('auth-email-form'), retry = $('auth-retry');
const guest = $('auth-guest');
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

function openWorkspace() {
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
  if (meta) meta.setAttribute('content', theme === 'light' ? '#f7f6f2' : '#050506');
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

const pwInput = $('auth-password'), pwToggle = $('auth-pw-toggle');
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
    user = null; account.hidden = true; panel.hidden = false;
    $('auth-heading').textContent = 'Sign in to StudyPilot';
    const guestStatus = showGuestOption();
    const error = errors[query.get('error')] || (guestStatus === 'expired' ? errors.guest : '');
    message(error || 'Choose how to sign in.', Boolean(error));
    return false;
  }
  user = session.user;
  const profile = localStorage.getItem('studypilot-learner:' + user.id);
  if (profile && query.get('account') !== '1') { openWorkspace(); return true; }
  panel.hidden = true; account.hidden = false;
  $('auth-heading').textContent = profile ? 'Your StudyPilot account' : 'Set up your learning workspace';
  $('auth-display-name').value = user.name;
  $('auth-onboarding').hidden = Boolean(profile);
  $('auth-open-workspace').hidden = !profile;
  $('auth-account-name').textContent = profile || user.name;
  const avatar = $('auth-account-avatar');
  if (avatar) avatar.textContent = (profile || user.name || 'S').trim().charAt(0).toUpperCase();
  const subtitle = $('auth-subtitle');
  if (subtitle) subtitle.textContent = profile ? 'Manage your session or jump back into StudyPilot.' : 'Choose a display name for your browser workspace.';
  message(profile ? 'You are signed in.' : 'Your learner preferences are saved in this browser.');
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
  panel.hidden = false; retry.hidden = false;
  if (showGuestOption() === 'expired') message(errors.guest + ' ' + notice.textContent, true);
});
retry.onclick = restore;
guest.onclick = () => run(async () => {
  if (startGuest(localStorage).status !== 'active') {
    showGuestOption();
    message(errors.guest, true);
    return;
  }
  sessionStorage.removeItem('studypilot-hosted-workspace');
  location.replace('/study.html');
});
$('auth-google').onclick = () => run(async () => {
  message('Opening Google…');
  const { redirect } = await call('google', {});
  location.assign(redirect);
});
$('auth-toggle').onclick = () => {
  register = !register;
  $('auth-name-label').hidden = !register; $('auth-name').required = register;
  $('auth-password').autocomplete = register ? 'new-password' : 'current-password';
  $('auth-password').placeholder = register ? 'Minimum 8 characters' : 'Enter your password';
  $('auth-submit').textContent = register ? 'Create account' : 'Sign in with email';
  $('auth-toggle').textContent = register ? 'Use an existing account' : 'Create an account';
  const hint = $('auth-password-hint'); if (hint) hint.hidden = !register;
  const prefix = $('auth-toggle-prefix'); if (prefix) prefix.textContent = register ? 'Already have an account?' : 'New to StudyPilot?';
  const subtitle = $('auth-subtitle'); if (subtitle) subtitle.textContent = register
    ? 'Create a free account to keep your courses and progress.'
    : 'Continue your courses, daily plans, and Pip sessions.';
  $('auth-heading').textContent = register ? 'Create your account' : 'Sign in to StudyPilot';
};
form.onsubmit = event => {
  event.preventDefault();
  run(async () => {
    try {
      await call(register ? 'signup' : 'signin', { email: $('auth-email').value, password: $('auth-password').value,
        ...(register ? { name: $('auth-name').value } : {}) });
      if (!await check()) message('Check your inbox for verification, then sign in.');
    } finally { $('auth-password').value = ''; }
  });
};
$('auth-onboarding').onsubmit = event => {
  event.preventDefault();
  if (!user) return;
  const name = $('auth-display-name').value.trim();
  if (!name) { message('Enter a name to continue.', true); return; }
  localStorage.setItem('studypilot-learner:' + user.id, name);
  openWorkspace();
};
$('auth-open-workspace').onclick = event => { event.preventDefault(); openWorkspace(); };
$('auth-logout').onclick = () => run(async () => {
  await call('logout', {});
  sessionStorage.removeItem('studypilot-hosted-workspace');
  location.replace('/auth.html');
});
restore();
