const $ = id => document.getElementById(id);
const query = new URL(location.href).searchParams;
const panel = $('auth-form-panel'), account = $('auth-account-panel'), notice = $('auth-message');
const form = $('auth-email-form'), retry = $('auth-retry');
let register = false, user = null, busy = false;
const errors = {
  expired: 'The sign-in attempt expired. Start again.',
  cancelled: 'Google sign-in was cancelled. Try again or sign in with email.',
  unavailable: 'Could not reach the sign-in service. Try again.',
  session: 'Your session expired. Sign in again.',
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
  location.replace('/study.html');
}

async function check() {
  const session = await call('session');
  if (!session.user) {
    user = null; account.hidden = true; panel.hidden = false;
    $('auth-heading').textContent = 'Sign in to StudyPilot';
    message(errors[query.get('error')] || 'Choose how to sign in.', Boolean(errors[query.get('error')]));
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
});
retry.onclick = restore;
$('auth-google').onclick = () => run(async () => {
  message('Opening Google…');
  const { redirect } = await call('google', {});
  location.assign(redirect);
});
$('auth-toggle').onclick = () => {
  register = !register;
  $('auth-name-label').hidden = !register; $('auth-name').required = register;
  $('auth-password').autocomplete = register ? 'new-password' : 'current-password';
  $('auth-submit').textContent = register ? 'Create account' : 'Sign in with email';
  $('auth-toggle').textContent = register ? 'Use an existing account' : 'Create an account';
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
