import {guard,matches,signOut} from './learner.js';
import { guestSession, guestStorageKey } from './guest-session.js';
import {cacheLearnerContext, currentLearnerContextOwner} from './learner-context.js';

guard();
const nav = document.querySelector('nav.top-actions, .course-header nav');
const account = document.createElement('a');
account.href = '/auth.html?account=1';
account.textContent = 'Account';
nav?.append(account);

let checking = false, guestTimer;
const hostedTab=()=>sessionStorage.getItem('studypilot-hosted-workspace')==='1';
const gate=document.createElement('section');
gate.className='session-gate';
gate.setAttribute('aria-label','Account session');
const note=document.createElement('p');
note.setAttribute('role','status');
const retry=document.createElement('button');
retry.type='button';
retry.textContent='Retry session check';
retry.onclick=()=>void checkSession();
const manage=account.cloneNode(true);
gate.append(note,retry,manage);
function seal(){
  if (!hostedTab()) return;
  document.body.hidden=true;
  document.body.inert=true;
  note.textContent='Checking your session…';
  retry.hidden=true;
  document.documentElement.append(gate);
}
function unavailable(){
  if(document.body.inert){
    note.textContent='Your account could not be checked. Reconnect to open this workspace.';
    retry.hidden=false;
    retry.disabled=false;
    retry.focus();
  }
  else account.title='Session check unavailable. Open Account to retry.';
}
// Do not restore a cached account view until the server confirms the same learner.
seal();
window.addEventListener('pagehide',seal);
async function checkSession(refresh = false) {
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
  retry.disabled=true;
  try {
    const response = await fetch('/api/web-auth?action=session', { signal: AbortSignal.timeout(8500), cache: 'no-store' });
    const id=response.ok?(await response.json()).user?.id:null;
    if(!hostedTab())return;
    if(response.status===401||response.ok&&!matches(id)){
      document.body.replaceChildren();
      signOut();location.replace('/auth.html?error=session');
    }else if(!response.ok)unavailable();
    else{
      gate.remove();
      document.body.hidden=false;
      document.body.inert=false;
      account.removeAttribute('title');
      if(refresh===true)void refreshApprovedContext(id);
    }
  } catch {
    unavailable();
  } finally { checking = false; retry.disabled=false; }
}
async function refreshApprovedContext(id) {
  const owner = 'account-'+encodeURIComponent(id);
  if(currentLearnerContextOwner()!==owner)return;
  try{
    const response=await fetch('/api/web-auth?action=learner',{
      method:'POST',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(8500),
      headers:{'Content-Type':'application/json'},body:JSON.stringify({operation:'read',expectedAccount:id}),
    });
    if(response.ok)cacheLearnerContext(owner,await response.json());
  }catch{/* Account-context refresh is optional for local study. */}
}
window.addEventListener('storage', event => {
  if (event.key === guestStorageKey || event.key === null) void checkSession();
});
window.addEventListener('pageshow', () => void checkSession(true));
document.addEventListener('visibilitychange', () => { if (!document.hidden) void checkSession(true); });
const idleTimer=setInterval(() => {
  if(!document.hidden)void checkSession(true);
},60000);
window.addEventListener('studypilot:leave',()=>clearInterval(idleTimer));
void checkSession(true);
