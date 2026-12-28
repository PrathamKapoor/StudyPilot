'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { onlineServices, isDevelopmentToken } = require('./online-services.cjs');
const { registerStudent } = require('./student.cjs');
const production = require('./production-services.json');

test('packaged services are pinned regardless of environment while developer services stay on loopback', () => {
  const devAuth = 'https://development.neon.tech/neondb/auth';
  const local = 'http://127.0.0.1:3015/api/v1/inference';
  const fixture = { STUDYPILOT_GATEWAY_URL: local, STUDYPILOT_NEON_AUTH_URL: devAuth, STUDYPILOT_AUTH_ORIGIN: 'http://localhost:3000' };
  assert.deepEqual(onlineServices(true, {}), production);
  assert.deepEqual(onlineServices(true, fixture), production);
  assert.deepEqual(onlineServices(false, fixture), { gatewayUrl: local, authUrl: devAuth, authOrigin: 'http://localhost:3000' });
  assert.equal(onlineServices(false, {}).gatewayUrl, null);
  assert.equal(onlineServices(false, { STUDYPILOT_GATEWAY_URL: 'https://unrelated.invalid/api/v1/inference' }).gatewayUrl, null);
  assert.equal(onlineServices(false, { ...fixture, STUDYPILOT_NEON_AUTH_URL: production.authUrl }).authUrl, null);
  const jwt = origin => 'fixture.' + Buffer.from(JSON.stringify({ iss: origin })).toString('base64url') + '.fixture';
  assert.equal(isDevelopmentToken(jwt(new URL(production.authUrl).origin), devAuth), false);
  assert.equal(isDevelopmentToken(jwt(new URL(devAuth).origin), devAuth), true);
  assert.equal(isDevelopmentToken('development_credential_example_12345', null), true);
});

test('packaged identity sends the bearer only to the approved gateway, regardless of old build metadata', async t => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'student-online-'));
  t.after(() => fs.rm(folder, { force: true, recursive: true }));
  const handlers = new Map(), requests = [];
  const token = 'synthetic.test.bearer_value';
  const session = { user: { id: 'fixture-learner' }, session: { id: 'fixture-session' } };
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    requests.push({ url, options });
    assert.equal(options.redirect, 'error');
    if (url === production.gatewayUrl && !options.headers.Authorization) {
      return Response.json({ error: { code: 'unauthorized' } }, { status: 401 });
    }
    if (url === production.gatewayUrl) {
      assert.equal(options.headers.Authorization, `Bearer ${token}`);
      const { requestId } = JSON.parse(options.body);
      return new Response(`data: ${JSON.stringify({ version: 1, requestId, sequence: 1, type: 'complete', data: {} })}\n\n`,
        { headers: { 'content-type': 'text/event-stream' } });
    }
    assert.equal(options.headers.Origin, production.authOrigin);
    assert.equal(options.headers.Authorization, undefined);
    if (url === production.authUrl + '/token') return Response.json({ token });
    assert.ok([production.authUrl + '/sign-in/email', production.authUrl + '/get-session'].includes(url));
    return Response.json(session);
  });
  registerStudent({
    handle: (name, action) => handlers.set(name, action),
    app: { isPackaged: true, getPath: () => folder }, win: { isDestroyed: () => true },
    dialog: {}, shell: {}, buildInfo: { authUrl: 'https://unrelated.neon.tech/auth' },
  });
  const action = handlers.get('student');
  assert.deepEqual(await action('entry-auth-status'), { available: true });
  assert.equal(await action('gateway-check'), 'authentication_required');
  await action('entry-email', { email: 'student@example.invalid', password: 'fixture-password' });
  await action('create', { name: 'Fixture Student', passphrase: 'synthetic local passphrase', linkHosted: true });
  const status = await action('status');
  assert.equal(status.gatewayAuthenticated, true);
  assert.equal(status.hosted, false);
  await assert.rejects(action('gateway-session', { token }), /configured development identity/);
  const result = await handlers.get('gateway-request')({ version: 1, requestId: '12345678-1234-4234-8234-123456789abc', type: 'outline', publicOnly: true,
    input: { topic: 'Queueing theory', level: 'beginner' } });
  assert.equal(result.type, 'complete');
  assert.deepEqual(requests.filter(row => row.options.headers.Authorization).map(row => row.url), [production.gatewayUrl]);
});
