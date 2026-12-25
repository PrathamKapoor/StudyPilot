'use strict';
const { createServer } = require('node:http');
const { randomBytes, timingSafeEqual } = require('node:crypto');

const verifierKey = 'neon_auth_session_verifier';
const sameState = (value, state) => value?.length === state.length &&
  Buffer.byteLength(value) === state.length && timingSafeEqual(Buffer.from(value), Buffer.from(state));

async function googleHandoff({ signal, authorize, exchange, openBrowser, timeoutMs = 180_000 }) {
  const deadline = AbortSignal.timeout(timeoutMs);
  const attempt = AbortSignal.any([signal, deadline]);
  const state = randomBytes(32).toString('hex');
  const nonce = randomBytes(18).toString('base64');
  let origin, consumed = false, ready = false, finish, fail;
  const received = new Promise((resolve, reject) => { finish = resolve; fail = reject; });
  received.catch(() => {});
  const server = createServer((request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Connection', 'close');
    response.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'nonce-" + nonce + "'; frame-ancestors 'none'; base-uri 'none'");
    response.setHeader('Content-Type', 'text/html; charset=utf-8');
    function reject(status) {
      response.writeHead(status).end('<!doctype html><title>StudyPilot</title><p>This sign-in callback is unavailable.</p>');
    }
    if (!origin || request.method !== 'GET' || request.headers.host !== new URL(origin).host ||
      !request.url?.startsWith('/') || request.url.length > 8192) return reject(400);
    let url;
    try { url = new URL(request.url, origin); } catch { return reject(400); }
    if (url.origin !== origin || url.pathname !== '/oauth/callback') return reject(404);
    if (consumed || attempt.aborted) return reject(410);
    const params = url.searchParams, verifiers = params.getAll(verifierKey), errors = params.getAll('error');
    const verifier = verifiers[0];
    if (!ready || params.getAll('state').length !== 1 || !sameState(params.get('state'), state) ||
      !(errors.length === 1 && !verifiers.length || !errors.length && verifiers.length === 1 &&
        /^[A-Za-z0-9._~+/=-]{16,4096}$/.test(verifier))) return reject(400);
    consumed = true;
    const message = errors.length ? 'Google sign-in was interrupted. Return to StudyPilot.' :
      'Return to StudyPilot to finish signing in.';
    response.end('<!doctype html><title>StudyPilot</title><p>' + message +
      '</p><script nonce="' + nonce + '">history.replaceState(null,"","/complete")</script>');
    if (errors.length) fail(Error('Google sign-in was denied or cancelled. Try again when ready.'));
    else finish(verifier);
  });
  server.requestTimeout = 5000;
  server.headersTimeout = 5000;
  server.maxConnections = 12;
  const onAbort = () => fail(attempt.reason);
  attempt.addEventListener('abort', onAbort, { once: true });
  try {
    attempt.throwIfAborted();
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    attempt.throwIfAborted();
    origin = 'http://127.0.0.1:' + server.address().port;
    const callback = origin + '/oauth/callback?state=' + state;
    const launch = await authorize({ origin, callback, signal: attempt });
    attempt.throwIfAborted();
    ready = true;
    // An OS launcher need not resolve promptly if the browser is unavailable.
    const verifier = await Promise.race([received, Promise.resolve().then(() => openBrowser(launch)).then(() => received)]);
    attempt.throwIfAborted();
    const token = await exchange({ origin, verifier, signal: attempt });
    attempt.throwIfAborted();
    return token;
  } catch (error) {
    if (signal.aborted) throw Error('Google sign-in was cancelled.');
    if (deadline.aborted) throw Error('Google sign-in expired. Start again in StudyPilot.');
    if (error?.message === 'Google sign-in was denied or cancelled. Try again when ready.') throw error;
    throw Error('Google sign-in could not be verified. Try again or use email sign-in.');
  } finally {
    attempt.removeEventListener('abort', onAbort);
    server.close();
    server.closeIdleConnections();
  }
}

module.exports = { googleHandoff };
