'use strict';
const { googleHandoff } = require('./google-handoff.cjs');
const { createHash } = require('node:crypto');

function createHostedAuth(value, trustedOrigin = 'http://localhost:3000', fetcher = fetch) {
  if (!value) return null;
  const url = new URL(value), origin = new URL(trustedOrigin);
  if (url.protocol !== 'https:' || !url.hostname.endsWith('.neon.tech') || !/^\/(?:[^/]+\/)?auth\/?$/.test(url.pathname)
    || url.username || url.password || url.search || url.hash || url.port || origin.origin !== trustedOrigin
    || (origin.protocol !== 'https:' && trustedOrigin !== 'http://localhost:3000')) throw Error('Invalid hosted identity configuration.');
  const base = url.href.replace(/\/$/, '');
  const cookies = new Map();
  async function request(path, signal, body, requestOrigin = trustedOrigin) {
    const cookie = [...cookies.values()].join('; ');
    const response = await fetcher(base + path, {
      method: body ? 'POST' : 'GET', redirect: 'error',
      headers: { Origin: requestOrigin, ...(cookie ? { Cookie: cookie } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      throw Error(response.status === 429 ? 'Too many sign-in attempts. Try again later.' : 'Hosted sign-in could not be verified.');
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
    async accountId(signal) {
      const result = await request('/get-session', signal);
      const id = result?.user?.id;
      if (!result?.session || typeof id !== 'string' || !id || id.length > 200) throw Error('The hosted session expired. Sign in again.');
      return createHash('sha256').update(url.origin + ':' + id).digest('hex');
    },
    async signIn(email, password, signal) {
      cookies.clear();
      if (typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        || typeof password !== 'string' || password.length < 8 || password.length > 128) throw Error('Enter a valid hosted email and password.');
      await request('/sign-in/email', signal, { email, password, rememberMe: false });
      return token(signal);
    },
    async signUp(name, email, password, signal) {
      cookies.clear();
      const trimmedName = typeof name === 'string' ? name.trim() : '';
      const trimmedEmail = typeof email === 'string' ? email.trim() : '';
      if (!trimmedName || trimmedName.length > 100) throw Error('Enter your name to create an account.');
      if (trimmedEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) throw Error('Enter a valid email address.');
      if (typeof password !== 'string' || password.length < 8 || password.length > 128) throw Error('Use a password of at least 8 characters.');
      const response = await request('/sign-up/email', signal, {
        name: trimmedName, email: trimmedEmail, password,
      }).catch(error => {
        if (/Too many/.test(error.message)) throw error;
        throw Error('Could not create account. If you already have an account, sign in.');
      });
      if (!response?.session && !cookies.size) {
        return { token: null, verificationRequired: true };
      }
      try {
        const issued = await token(signal);
        return { token: issued, verificationRequired: false };
      } catch {
        return { token: null, verificationRequired: true };
      }
    },
    async signInGoogle(openBrowser, signal) {
      cookies.clear();
      return googleHandoff({
        signal, openBrowser,
        async authorize({ origin, callback, signal }) {
          const result = await request('/sign-in/social', signal, {
            provider: 'google', callbackURL: callback, errorCallbackURL: callback, disableRedirect: true,
          }, origin);
          const launch = new URL(result.url);
          if (launch.origin !== url.origin || launch.pathname !== url.pathname.replace(/\/$/, '') + '/sign-in/social/init' ||
            launch.username || launch.password || launch.hash || launch.searchParams.getAll('token').length !== 1 ||
            [...launch.searchParams.keys()].length !== 1 || !launch.searchParams.get('token') ||
            !['__Secure-neon-auth.session_challenge', '__Secure-neon-auth.session_challange'].some(name => cookies.has(name))) {
            throw Error('Google sign-in could not be started.');
          }
          return launch.href;
        },
        async exchange({ origin, verifier, signal }) {
          const query = new URLSearchParams({ neon_auth_session_verifier: verifier });
          const session = await request('/get-session?' + query, signal, undefined, origin);
          if (!session?.session || !session.user?.id) throw Error('Google session could not be verified.');
          return (await request('/token', signal, undefined, origin)).token;
        },
      });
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
