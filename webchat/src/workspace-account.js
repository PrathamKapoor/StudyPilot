import {guard,matches,signOut} from './learner.js';
import { guestSession, guestStorageKey } from './guest-session.js';

guard();
const nav = document.querySelector('nav.top-actions, .course-header nav');
const account = document.createElement('a');
account.href = '/auth.html?account=1';
account.textContent = 'Account';
nav?.append(account);

let checking = false, guestTimer;
async function checkSession() {
  clearTimeout(guestTimer);
  const guest = guestSession(localStorage);
  const hosted = sessionStorage.getItem('studypilot-hosted-workspace') === '1';
  account.textContent = guest.status === 'active' ? 'Guest · Sign in' : 'Account';
  if (guest.status === 'active') guestTimer = setTimeout(checkSession, Math.max(0, guest.expiresAt - Date.now()));
  if (!hosted && guest.status === 'expired') {
    location.replace('/auth.html?error=guest');
    return;
  }
  if (checking || !hosted) return;
  checking = true;
  try {
    const response = await fetch('/api/web-auth?action=session', { signal: AbortSignal.timeout(8500), cache: 'no-store' });
    const id=response.ok?(await response.json()).user?.id:null;
    if(response.status===401||response.ok&&!matches(id)){
      document.body.replaceChildren();
      signOut();location.replace('/auth.html?error=session');
    }else if(!response.ok)account.title='Session check unavailable. Open Account to retry.';
  } catch {
    account.title = 'Session check is temporarily unavailable. Open Account to retry.';
  } finally { checking = false; }
}
window.addEventListener('storage', event => {
  if (event.key === guestStorageKey || event.key === null) void checkSession();
});
window.addEventListener('pageshow', checkSession);
document.addEventListener('visibilitychange', () => { if (!document.hidden) void checkSession(); });
const idleTimer=setInterval(checkSession, 60000);
window.addEventListener('studypilot:leave',()=>clearInterval(idleTimer));
void checkSession();
