import { randomBytes, timingSafeEqual } from 'node:crypto';
import { streamGateway } from './v1/inference.js';
import { createLearnerStore } from '../server/learner-sync.js';

const endpoint = '/api/web-auth';
const stateKey = 'studypilot_auth_state';
const verifierKey = 'neon_auth_session_verifier';
const neonCookie = /^(?:__Secure-)?(?:neon-auth|better-auth)\.[A-Za-z0-9_.-]+$/;
const noSession = { user: null };
const localOrigin = /^http:\/\/(?:localhost|127\.0\.0\.1):\d+$/;
const safeCookie = /^[\x21-\x2b\x2d-\x3a\x3c-\x5b\x5d-\x7e]*$/;

function originFor(req, env) {
  const options = [env.STUDYPILOT_WEB_AUTH_ORIGIN, env.VERCEL_URL && 'https://' + env.VERCEL_URL,
    env.VERCEL_ENV === 'production' && 'https://ask-pip.vercel.app'];
  return options.find(value => {
    if (typeof value !== 'string') return false;
    const url = new URL(value);
    return url.host === req.headers.host && url.origin === value && (url.protocol === 'https:' || localOrigin.test(value));
  });
}

function parseCookies(header = '') {
  const cookies = new Map();
  for (const item of header.slice(0, 16000).split(';')) {
    const i = item.indexOf('=');
    if (i < 1) continue;
    const key = item.slice(0, i).trim(), value = item.slice(i + 1).trim();
    if ((neonCookie.test(key) || key === stateKey) && safeCookie.test(value) && !cookies.has(key)) cookies.set(key, value);
  }
  return cookies;
}

const sessionPresent = user => typeof user?.id === 'string' && user.id.length <= 200 && user.id.length > 0;
const visibleUser = user => ({ id: user.id, name: typeof user.name === 'string' ? user.name.slice(0, 100) : '' });

export function createWebAuth({ env = process.env, fetcher = fetch, streamInference = ({ req, res, identity }) => streamGateway(req, res, identity), learnerStore } = {}) {
  let learner = learnerStore;
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    let origin, base;
    try {
      origin = originFor(req, env);
      base = new URL(env.NEON_AUTH_URL || env.STUDYPILOT_NEON_NEON_AUTH_BASE_URL);
      if (!origin || base.protocol !== 'https:' || !base.hostname.endsWith('.neon.tech') || base.port || base.username ||
        base.password || base.search || base.hash || !/^\/(?:[^/]+\/)?auth\/?$/.test(base.pathname)) throw Error();
    } catch { return res.status(503).json({ error: 'Sign-in is unavailable on this site. Try again later or use an offline desktop profile.' }); }
    const query = new URL(req.url, origin).searchParams;
    const action = query.get('action');
    const reading = action === 'session' || action === 'callback';
    if (req.method !== (reading ? 'GET' : 'POST')) return res.status(405).json({ error: 'Unsupported sign-in request.' });
    if (!reading && (req.headers.origin !== origin || !/^application\/json(?:;|$)/i.test(req.headers['content-type'] || ''))) {
      return res.status(403).json({ error: 'Open the StudyPilot sign-in page and try again.' });
    }
    const cookies = parseCookies(req.headers.cookie);
    const cookieHeader = [...cookies].filter(([key]) => neonCookie.test(key)).map(([key, value]) => key + '=' + value).join('; ');
    const outgoing = [];
    const attributes = '; Path=' + endpoint + '; HttpOnly; Secure; SameSite=Lax';
    const addCookie = (key, value, age = '') => outgoing.push(key + '=' + value + attributes + age);
    const flush = () => { if (outgoing.length) res.setHeader('Set-Cookie', outgoing); };
    const callback = error => {
      flush();
      res.setHeader('Location', '/auth.html' + (error ? '?error=' + error : ''));
      return res.status(303).end();
    };
    async function request(route, body, signal) {
      const upstream = await fetcher(base.href.replace(/\/$/, '') + route, {
        method: body ? 'POST' : 'GET', redirect: 'error', signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(7000)]) : AbortSignal.timeout(7000),
        headers: { Origin: origin, ...(cookieHeader ? { Cookie: cookieHeader } : {}),
          ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (upstream.ok) for (const item of upstream.headers.getSetCookie()) {
        const [pair] = item.split(';'), i = pair.indexOf('=');
        const key = pair.slice(0, i), value = pair.slice(i + 1);
        if (i <= 0 || !neonCookie.test(key) || !safeCookie.test(value)) continue;
        const age = item.match(/;\s*max-age=(-?\d+)/i)?.[1];
        addCookie(key, value, !value || age && Number(age) <= 0 ? '; Max-Age=0' :
          age ? '; Max-Age=' + Math.min(Number(age), 604800) : '');
      }
      const data = await upstream.json().catch(() => null);
      return { ok: upstream.ok, status: upstream.status, data };
    }
    try {
      if (action === 'inference' || action === 'learner') {
        if (!cookieHeader) return res.status(401).json({ error: { message: 'Sign in to use online inference.' } });
        const lifetime = new AbortController();
        const disconnect = () => lifetime.abort();
        res.once('close', disconnect);
        try {
          if (res.destroyed) return;
          const { data, ok, status } = await request('/get-session', undefined, lifetime.signal);
          if (lifetime.signal.aborted || res.destroyed) return;
          flush();
          if (!ok && status !== 401) return res.status(503).json({ error: { message: 'Could not check your session. Try again.' } });
          if (!ok || !data?.session || !sessionPresent(data.user)) {
            return res.status(401).json({ error: { message: 'Sign in to use online inference.' } });
          }
          const subject = base.origin + ':' + data.user.id;
          if (action === 'learner') {
            const {expectedAccount, ...payload} = req.body || {};
            if ((payload.operation !== 'read' || expectedAccount !== undefined) && expectedAccount !== data.user.id) {
              return res.status(409).json({ error: 'Your signed-in learner changed. Open Account again.' });
            }
            learner ||= createLearnerStore(env);
            const result = await learner(subject, payload);
            return res.status(result.status).json(result.status === 200 ? result.record : { error: result.error });
          }
          return await streamInference({ req, res, identity: { subject, mode: 'hosted' } });
        } catch (error) {
          if (!lifetime.signal.aborted && !res.destroyed) throw error;
          return;
        } finally {
          res.removeListener('close', disconnect);
        }
      }
      if (action === 'session') {
        if (!cookieHeader) return res.status(200).json(noSession);
        const { data, ok, status } = await request('/get-session');
        flush();
        if (!ok && status !== 401) return res.status(503).json({ error: 'Could not check your session. Try again.' });
        return res.status(200).json(ok && data?.session && sessionPresent(data.user) ? { user: visibleUser(data.user) } : noSession);
      }
      if (action === 'google') {
        const state = randomBytes(32).toString('hex');
        const returnTo = origin + endpoint + '?action=callback&state=' + state;
        const { ok, data } = await request('/sign-in/social', { provider: 'google', callbackURL: returnTo,
          errorCallbackURL: returnTo, disableRedirect: true });
        const launch = ok && data?.url ? new URL(data.url) : null;
        if (!launch || launch.origin !== base.origin || launch.username || launch.password || launch.hash ||
          launch.pathname !== base.pathname.replace(/\/$/, '') + '/sign-in/social/init' ||
          launch.searchParams.getAll('token').length !== 1 || !launch.searchParams.get('token')) {
          return res.status(503).json({ error: 'Google sign-in could not start. Try again or use email.' });
        }
        addCookie(stateKey, state, '; Max-Age=180');
        flush();
        return res.status(200).json({ redirect: launch.href });
      }
      if (action === 'callback') {
        const state = query.get('state'), saved = cookies.get(stateKey), verifier = query.get(verifierKey);
        if (query.getAll('state').length !== 1 || !/^[a-f0-9]{64}$/.test(state || '') || !/^[a-f0-9]{64}$/.test(saved || '') ||
          !timingSafeEqual(Buffer.from(state), Buffer.from(saved))) return callback('expired');
        addCookie(stateKey, '', '; Max-Age=0');
        if (query.has('error')) return callback('cancelled');
        if (query.getAll(verifierKey).length !== 1 || !/^[A-Za-z0-9._~+/=-]{16,4096}$/.test(verifier || '')) return callback('expired');
        const { ok, data } = await request('/get-session?' + new URLSearchParams({ [verifierKey]: verifier }));
        return callback(ok && data?.session && sessionPresent(data.user) ? null : 'expired');
      }
      if (action === 'logout') {
        if (cookieHeader) await request('/sign-out', {}).catch(() => {});
        for (const key of cookies.keys()) addCookie(key, '', '; Max-Age=0');
        flush();
        return res.status(200).json(noSession);
      }
      if (action === 'signin' || action === 'signup') {
        const { email, password, name } = req.body || {};
        if (typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
          typeof password !== 'string' || password.length < 8 || password.length > 128 ||
          (action === 'signup' && (typeof name !== 'string' || !name.trim() || name.length > 100))) {
          return res.status(400).json({ error: 'Enter a valid email and a password of at least eight characters.' });
        }
        const { data, ok, status } = await request(action === 'signup' ? '/sign-up/email' : '/sign-in/email', {
          email: email.trim(), password, ...(action === 'signup' ? { name: name.trim(), callbackURL: origin + '/auth.html' } : {}),
        });
        if (ok && sessionPresent(data?.user)) {
          flush();
          return res.status(200).json({ accepted: true });
        }
        return res.status(status === 429 ? 429 : 400).json({ error: status === 429 ? 'Too many attempts. Try again shortly.' :
          action === 'signup' ? 'Account creation failed. If you already have an account, sign in.' : 'Sign-in failed. Check your email and password, or verify your email.' });
      }
      return res.status(404).json({ error: 'Unknown sign-in action.' });
    } catch {
      if (action === 'callback') return callback('unavailable');
      return res.status(503).json({ error: 'Could not reach the sign-in service. Try again.' });
    }
  };
}

export default createWebAuth();
