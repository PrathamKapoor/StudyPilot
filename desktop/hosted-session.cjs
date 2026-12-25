'use strict';

function createHostedAuth(value, trustedOrigin = 'http://localhost:3000') {
  if (!value) return null;
  const url = new URL(value), origin = new URL(trustedOrigin);
  if (url.protocol !== 'https:' || !url.hostname.endsWith('.neon.tech') || !/^\/(?:[^/]+\/)?auth\/?$/.test(url.pathname)
    || url.username || url.password || url.search || url.hash || url.port || origin.origin !== trustedOrigin
    || (origin.protocol !== 'https:' && trustedOrigin !== 'http://localhost:3000')) throw Error('Invalid hosted identity configuration.');
  const base = url.href.replace(/\/$/, '');
  const cookies = new Map();
  async function request(path, signal, body) {
    const cookie = [...cookies.values()].join('; ');
    const response = await fetch(base + path, {
      method: body ? 'POST' : 'GET', redirect: 'error',
      headers: { Origin: trustedOrigin, ...(cookie ? { Cookie: cookie } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      throw Error(response.status === 429 ? 'Too many sign-in attempts. Try again later.' : 'Hosted email sign-in could not be verified.');
    }
    for (const header of response.headers.getSetCookie()) {
      const pair = header.split(';')[0], end = pair.indexOf('=');
      if (end <= 0) continue;
      if (pair.length === end + 1) cookies.delete(pair.slice(0, end));
      else cookies.set(pair.slice(0, end), pair);
    }
    return response.json();
  }
  const token = async signal => {
    const session = await request('/get-session', signal);
    if (!session?.session) throw Error('Hosted session expired. Sign in again.');
    return (await request('/token', signal)).token;
  };
  return {
    async signIn(email, password, signal) {
      cookies.clear();
      if (typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        || typeof password !== 'string' || password.length < 8 || password.length > 128) throw Error('Enter a valid hosted email and password.');
      await request('/sign-in/email', signal, { email, password, rememberMe: false });
      return token(signal);
    },
    refresh: token,
    async signOut() {
      try { if (cookies.size) await request('/sign-out', AbortSignal.timeout(3000), {}); }
      finally { cookies.clear(); }
    },
    clear() { cookies.clear(); },
  };
}
module.exports = { createHostedAuth };
