const nav = document.querySelector('nav.top-actions');
const account = document.createElement('a');
account.href = '/auth.html?account=1';
account.textContent = 'Account';
nav?.append(account);

let checking = false;
async function checkSession() {
  if (checking || sessionStorage.getItem('studypilot-hosted-workspace') !== '1') return;
  checking = true;
  try {
    const response = await fetch('/api/web-auth?action=session', { signal: AbortSignal.timeout(8500), cache: 'no-store' });
    if (response.ok && !(await response.json()).user) location.replace('/auth.html?error=session');
  } catch {
    account.title = 'Session check is temporarily unavailable. Open Account to retry.';
  } finally { checking = false; }
}
window.addEventListener('pageshow', checkSession);
document.addEventListener('visibilitychange', () => { if (!document.hidden) void checkSession(); });
setInterval(checkSession, 60000);
