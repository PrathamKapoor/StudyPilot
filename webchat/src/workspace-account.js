import {guard,matches,signOut} from './learner.js';
import { guestSession, guestStorageKey } from './guest-session.js';

guard();
const nav = document.querySelector('nav.top-actions, .course-header nav');
const account = document.createElement('a');
account.href = '/auth.html?account=1';
account.textContent = 'Account';
nav?.append(account);

let checking = false, guestTimer;
const hostedTab=()=>sessionStorage.getItem('studypilot-hosted-workspace')==='1';
function seal(){
  if (!hostedTab()) return;
  document.body.hidden=true;
  document.body.inert=true;
}
function unavailable(){
  if(document.body.inert) location.replace('/auth.html?account=1&error=unavailable');
  else account.title='Session check unavailable. Open Account to retry.';
}
// Do not restore a cached account view until the server confirms the same learner.
seal();
window.addEventListener('pagehide',seal);
async function checkSession() {
  clearTimeout(guestTimer);
  const guest = guestSession(localStorage);
  const hosted = hostedTab();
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
    if(!hostedTab())return;
    if(response.status===401||response.ok&&!matches(id)){
      document.body.replaceChildren();
      signOut();location.replace('/auth.html?error=session');
    }else if(!response.ok)unavailable();
    else{
      document.body.hidden=false;
      document.body.inert=false;
      account.removeAttribute('title');
    }
  } catch {
    unavailable();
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
