'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { googleHandoff } = require('./google-handoff.cjs');
const { createHostedAuth } = require('./hosted-session.cjs');

const verifier = 'sample-one-time-verifier-0123456789';
const auth = 'https://test.neon.tech/neondb/auth';
const sessionToken = 'synthetic-session-token-for-tests';
const complete = callback => {
  const url = new URL(callback);
  url.searchParams.set('neon_auth_session_verifier', verifier);
  return url;
};

test('Google hands off a verifier while the verified session stays in main-process requests', async () => {
  let callback, originalOrigin, browserDone, exchanges = 0;
  const hosted = createHostedAuth(auth, 'http://localhost:3000', async (target, options) => {
    const url = new URL(target), path = url.pathname.split('/').at(-1);
    assert.equal(url.origin, new URL(auth).origin);
    if (path === 'social') {
      const body = JSON.parse(options.body);
      assert.equal(body.provider, 'google');
      assert.equal(body.errorCallbackURL, body.callbackURL);
      callback = body.callbackURL;
      originalOrigin = options.headers.Origin;
      assert.equal(new URL(callback).origin, originalOrigin);
      return Response.json({ url: auth + '/sign-in/social/init?token=launch' }, { headers: {
        'Set-Cookie': '__Secure-neon-auth.session_challenge=challenge; HttpOnly; Secure',
      } });
    }
    if (path === 'get-session') {
      if (url.searchParams.has('neon_auth_session_verifier')) {
        exchanges++;
        assert.equal(url.searchParams.get('neon_auth_session_verifier'), verifier);
        assert.equal(options.headers.Origin, originalOrigin);
        assert.equal(options.headers.Cookie, '__Secure-neon-auth.session_challenge=challenge');
        const replay = await fetch(complete(callback));
        assert.equal(replay.status, 410);
      }
      return Response.json({ session: { id: 'session' }, user: { id: 'student' } }, { headers: {
        'Set-Cookie': 'neon.session=ephemeral; HttpOnly; Secure',
      } });
    }
    assert.equal(path, 'token');
    assert.equal(url.search, '');
    assert.match(options.headers.Cookie, /neon.session=ephemeral/);
    return Response.json({ token: sessionToken });
  });
  async function openBrowser(url) {
    assert.equal(url, auth + '/sign-in/social/init?token=launch');
    const wrong = complete(callback);
    wrong.searchParams.set('state', 'forged');
    assert.equal((await fetch(wrong)).status, 400);
    const malformed = complete(callback);
    malformed.searchParams.append('neon_auth_session_verifier', verifier);
    assert.equal((await fetch(malformed)).status, 400);
    const response = await fetch(complete(callback));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.doesNotMatch(await response.text(), /synthetic-session-token|sample-one-time-verifier/);
  }
  const result = await hosted.signInGoogle(url => { browserDone = openBrowser(url); return browserDone; },
    new AbortController().signal);
  await browserDone;
  assert.equal(result, sessionToken);
  assert.equal(exchanges, 1);
  assert.equal(await hosted.refresh(new AbortController().signal), sessionToken);
});

test('browser errors, expiration and cancellation never redeem a Google verifier', async () => {
  for (const situation of ['denied', 'expired', 'cancelled']) {
    let callback;
    const controller = new AbortController();
    await assert.rejects(googleHandoff({
      signal: controller.signal,
      timeoutMs: situation === 'expired' ? 35 : 3000,
      async authorize(input) { callback = input.callback; return auth; },
      async openBrowser() {
        if (situation === 'cancelled') controller.abort();
        if (situation === 'denied') {
          const denied = new URL(callback);
          denied.searchParams.set('error', 'access_denied');
          await fetch(denied).then(response => response.text());
        }
      },
      exchange() { assert.fail('Rejected attempt reached token exchange'); },
    }), new RegExp(situation));
    if (callback) await assert.rejects(fetch(complete(callback)));
  }
});

test('Google rejects unsafe launch targets and keeps email sign-in working', async () => {
  const calls = [];
  const hosted = createHostedAuth(auth, 'http://localhost:3000', async (target, opts) => {
    const path = new URL(target).pathname.split('/').at(-1);
    calls.push(path);
    if (path === 'social') return Response.json({ url: 'https://untrusted.example/sign-in' });
    if (path === 'email') {
      assert.equal(JSON.parse(opts.body).rememberMe, false);
      return Response.json({}, { headers: { 'Set-Cookie': 'session=local-memory; HttpOnly' } });
    }
    assert.equal(opts.headers.Cookie, 'session=local-memory');
    return Response.json(path === 'get-session' ? { session: { id: 'test' } } : { token: sessionToken });
  });
  const signal = new AbortController().signal;
  await assert.rejects(hosted.signInGoogle(() => assert.fail('Unexpected browser launch'), signal), /could not be verified/);
  assert.equal(await hosted.signIn('learner@example.test', 'example-password', signal), sessionToken);
  assert.deepEqual(calls, ['social', 'email', 'get-session', 'token']);
});

test('hosted email sign-up supports immediate sessions, verification pending, and input checks', async () => {
  const signal = new AbortController().signal;
  const calls = [];
  const immediate = createHostedAuth(auth, 'http://localhost:3000', async (target, opts) => {
    const path = new URL(target).pathname.split('/').at(-1);
    calls.push(path);
    if (path === 'email') {
      const body = JSON.parse(opts.body);
      assert.equal(body.name, 'Alex Rivera');
      assert.equal(body.email, 'alex@example.test');
      assert.equal(body.password, 'strong-password-1');
      return Response.json({ session: { id: 's1' }, user: { id: 'u1' } }, {
        headers: { 'Set-Cookie': 'session=signup-cookie; HttpOnly' },
      });
    }
    assert.equal(opts.headers.Cookie, 'session=signup-cookie');
    return Response.json(path === 'get-session' ? { session: { id: 's1' } } : { token: sessionToken });
  });
  await assert.rejects(immediate.signUp(' ', 'alex@example.test', 'strong-password-1', signal), /Enter your name/);
  await assert.rejects(immediate.signUp('Alex', 'not-an-email', 'strong-password-1', signal), /valid email/);
  await assert.rejects(immediate.signUp('Alex', 'alex@example.test', 'short', signal), /at least 8/);
  assert.deepEqual(await immediate.signUp(' Alex Rivera ', ' alex@example.test ', 'strong-password-1', signal), {
    token: sessionToken, verificationRequired: false,
  });
  assert.deepEqual(calls, ['email', 'get-session', 'token']);

  const verifyPending = createHostedAuth(auth, 'http://localhost:3000', async () => {
    return Response.json({ user: { id: 'u2' } });
  });
  assert.deepEqual(await verifyPending.signUp('Sam', 'sam@example.test', 'strong-password-2', signal), {
    token: null, verificationRequired: true,
  });
});
