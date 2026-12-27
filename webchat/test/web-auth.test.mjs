import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createWebAuth } from '../api/web-auth.js';

const origin = 'https://preview.example.com';
const neon = 'https://test.neon.tech/neondb/auth';
const session = { id: 's1', token: 'server-only-token' };
function invoke(handler, query, { method = 'GET', body, cookie, requestOrigin = origin, onResponse } = {}) {
  const result = { headers: {}, data: null };
  const response = Object.assign(new EventEmitter(), {
    setHeader(name, value) { result.headers[name] = value; },
    status(status) { result.status = status; return this; },
    json(data) { result.data = data; return this; },
    end() { return this; },
  });
  onResponse?.(response);
  return handler({ url: '/api/web-auth?' + query, method, body, headers: {
    host: 'preview.example.com', origin: requestOrigin, 'content-type': 'application/json', cookie,
  } }, response).then(() => result);
}

test('Google callback requires matching state, redeems the challenge and keeps tokens server-side', async () => {
  let callback, calls = 0;
  const handler = createWebAuth({ env: { NEON_AUTH_URL: neon, STUDYPILOT_WEB_AUTH_ORIGIN: origin }, async fetcher(url, opts) {
    calls++;
    if (url.endsWith('/sign-in/social')) {
      callback = JSON.parse(opts.body).callbackURL;
      return Response.json({ url: neon + '/sign-in/social/init?token=launch' }, {
        headers: { 'Set-Cookie': '__Secure-neon-auth.session_challenge=challenge; Domain=neon.tech' },
      });
    }
    assert.match(opts.headers.Cookie, /session_challenge=challenge/);
    assert.match(url, /neon_auth_session_verifier=single-use-verifier/);
    return Response.json({ user: { id: 'google-user' }, session }, {
      headers: { 'Set-Cookie': '__Secure-neon-auth.session_token=server-only-token; Path=/; Domain=neon.tech' },
    });
  } });
  const rejected = await invoke(handler, 'action=google', { method: 'POST', requestOrigin: 'https://wrong.example' });
  assert.equal(rejected.status, 403);
  const begin = await invoke(handler, 'action=google', { method: 'POST' });
  assert.equal(begin.status, 200);
  assert(begin.headers['Set-Cookie'].every(value => value.includes('HttpOnly; Secure; SameSite=Lax') && !value.includes('Domain=')));
  const cookie = begin.headers['Set-Cookie'].map(value => value.split(';')[0]).join('; ');
  const invalid = await invoke(handler, 'action=callback&state=wrong', { cookie });
  assert.equal(invalid.headers.Location, '/auth.html?error=expired');
  const complete = new URL(callback);
  complete.searchParams.set('neon_auth_session_verifier', 'single-use-verifier');
  const good = await invoke(handler, complete.search.slice(1), { cookie });
  assert.equal(good.headers.Location, '/auth.html');
  assert.equal(good.data, null);
  const replay = await invoke(handler, complete.search.slice(1));
  assert.equal(replay.headers.Location, '/auth.html?error=expired');
  assert.equal(calls, 2);
});

test('email auth is independent of gateway and returns minimal session data', async () => {
  const handler = createWebAuth({ env: { NEON_AUTH_URL: neon, STUDYPILOT_WEB_AUTH_ORIGIN: origin }, async fetcher(url) {
    assert.match(url, /\/(?:sign-in\/email|sign-out|get-session)$/);
    return Response.json({ user: { id: 'email-user', name: 'Learner', email: 'private@example.com' }, session });
  } });
  const login = await invoke(handler, 'action=signin', { method: 'POST', body: { email: 'a@example.com', password: 'test-password' } });
  assert.deepEqual(login.data, { accepted: true });
  const cookie = '__Secure-neon-auth.session_token=server-only-token';
  assert.deepEqual((await invoke(handler, 'action=session', { cookie })).data, { user: { id: 'email-user', name: 'Learner' } });
  const logout = await invoke(handler, 'action=logout', { method: 'POST', cookie });
  assert(logout.headers['Set-Cookie'][0].endsWith('Max-Age=0'));
  assert.deepEqual((await invoke(handler, 'action=session')).data, { user: null });
});

test('student inference verifies a same-origin account session before using the shared quota subject', async () => {
  let calls = 0;
  const handler = createWebAuth({
    env: { NEON_AUTH_URL: neon, STUDYPILOT_WEB_AUTH_ORIGIN: origin },
    async fetcher(url, options) {
      assert.equal(url, neon + '/get-session');
      assert.equal(options.headers.Cookie, '__Secure-neon-auth.session_token=browser-session');
      return Response.json({ user: { id: 'student-1' }, session });
    },
    async streamInference(args) {
      calls++;
      assert.deepEqual(args.identity, { subject: 'https://test.neon.tech:student-1', mode: 'hosted' });
      assert.deepEqual(args.req.body, { input: {} });
      args.res.status(200).end();
    },
  });
  const options = { method: 'POST', body: { input: {} }, cookie: '__Secure-neon-auth.session_token=browser-session' };
  assert.equal((await invoke(handler, 'action=inference', { ...options, requestOrigin:'https://other.example' })).status, 403);
  assert.equal((await invoke(handler, 'action=inference', { ...options, cookie: undefined })).status, 401);
  assert.equal((await invoke(handler, 'action=inference', options)).status, 200);
  assert.equal(calls, 1);
});

test('disconnect during session verification does not dispatch gateway work', async () => {
  let disconnected;
  const handler = createWebAuth({
    env: { NEON_AUTH_URL: neon, STUDYPILOT_WEB_AUTH_ORIGIN: origin },
    async fetcher() {
      disconnected.emit('close');
      return Response.json({ user: { id: 'student-1' }, session });
    },
    streamInference() { assert.fail('Cancelled request started inference'); },
  });
  await invoke(handler, 'action=inference', { method:'POST', body:{},
    cookie:'__Secure-neon-auth.session_token=browser-session', onResponse:res=>{disconnected=res} });
});

test('learner sync uses the authenticated owner and rejects a foreign origin before storage', async () => {
  const outcomes = [];
  const handler = createWebAuth({
    env: { NEON_AUTH_URL: neon, STUDYPILOT_WEB_AUTH_ORIGIN: origin },
    fetcher: async () => Response.json({ user: { id: 'learner-a' }, session }),
    learnerStore: async (owner, payload) => {
      outcomes.push({ owner, payload });
      return { status: 200, record: { revision: 0, profile: {}, memories: [] } };
    },
  });
  const body = { operation:'read', expectedAccount:'learner-a' };
  const cookie = '__Secure-neon-auth.session_token=synthetic';
  assert.equal((await invoke(handler, 'action=learner', { method:'POST', body })).status, 401);
  assert.equal((await invoke(handler, 'action=learner', { method:'POST', body, cookie, requestOrigin:'https://foreign.example' })).status, 403);
  assert.deepEqual(outcomes, []);
  assert.equal((await invoke(handler, 'action=learner', { method:'POST', body, cookie })).status, 200);
  assert.deepEqual(outcomes, [{ owner:'https://test.neon.tech:learner-a',payload:{operation:'read'} }]);
});

test('learner sync rejects mistaken writes after the authenticated account changes', async () => {
  let writes=0;
  const handler=createWebAuth({
    env:{NEON_AUTH_URL:neon,STUDYPILOT_WEB_AUTH_ORIGIN:origin},
    fetcher:async()=>Response.json({user:{id:'learner-b'},session}),
    learnerStore:async()=>{writes++;return {status:200,record:{revision:2}};},
  });
  const cookie='__Secure-neon-auth.session_token=synthetic';
  const request=body=>invoke(handler,'action=learner',{method:'POST',body,cookie});
  assert.equal((await request({operation:'clear',revision:1,expectedAccount:'learner-a'})).status,409);
  assert.equal((await request({operation:'clear',revision:1})).status,409);
  assert.equal((await request({operation:'read'})).status,409);
  assert.equal((await request({operation:'read',expectedAccount:'learner-a'})).status,409);
  assert.equal(writes,0);
  assert.equal((await request({operation:'clear',revision:1,expectedAccount:'learner-b'})).status,200);
  assert.equal(writes,1);
});
