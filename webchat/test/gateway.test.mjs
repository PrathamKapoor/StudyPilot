import test from 'node:test';
import assert from 'node:assert/strict';
import { createInference, eligibleEndpoint } from '../server/gateway/providers.js';
import { avlOutline, cleanOutline, cleanModule, coverage, extractIntent, parseGenerated } from '../server/gateway/curriculum.js';
import { createAuthenticator, createQuota, memoryGate } from '../server/gateway/access.js';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { createGateway } from '../server/gateway/handler.js';
import { educationalUrl, extractHtml } from '../server/gateway/research.js';
import { randomUUID } from 'node:crypto';

const outline = { title: 'Energy', modules: [
  { id: 'm1', title: 'Energy accounting', objective: 'Calculate the change in energy.',
    requires: [], lessons: [{ id: 'l1', title: 'Energy transfer', objective: 'Calculate the change in energy.', minutes: 20 }] },
] };
const excerpt = 'For a closed system, the change in internal energy equals heat added minus work done by the system.';
const source = { id: 's1', excerpt };
const lesson = {
  id: 'l1', body: excerpt + ' Work done by the system reduces its stored energy. A negative value for work describes work done on the system.',
  citations: [{ sourceId: 's1', quote: excerpt }],
  example: { text: 'Ten joules of heat minus four joules of work.', calculation: { operation: 'subtract', left: 10, right: 4, result: 6 } },
  assessment: { question: 'What is the change in energy?', choices: ['6 J', '14 J'], correct: 0, explanation: 'Subtract work done by the system from the heat added.', calculation: { operation: 'subtract', left: 10, right: 4, result: 6 } },
};

test('module coverage, supported quotations and arithmetic are checked', () => {
  const result = cleanModule({ moduleId: 'm1', lessons: [lesson] }, cleanOutline(outline), 'm1', [source]);
  assert.deepEqual(coverage(outline, [result]).missing, []);
  assert.equal(result.lessons[0].example.calculation.result, 6);
  assert.throws(() => cleanModule({ moduleId: 'm1', lessons: [{ ...lesson, citations: [{ sourceId: 's1', quote: 'The book does not say this.' }] }] }, outline, 'm1', [source]));
  const selected = cleanModule({ moduleId: 'm1', lessons: [{ ...lesson, citations: [{ sourceId: 's1', quoteId: 'q1' }] }] }, outline, 'm1', [source]);
  assert.deepEqual(selected.lessons[0].citations, [{ sourceId: 's1', quote: excerpt }]);
  assert.throws(() => cleanModule({ moduleId: 'm1', lessons: [{ ...lesson, citations: [{ sourceId: 's1', quoteId: 'q999' }] }] }, outline, 'm1', [source]), /citation/);
  for (const field of ['example', 'assessment']) {
    const incorrect = { ...lesson, [field]: { ...lesson[field], calculation: { ...lesson[field].calculation, result: 7 } } };
    assert.throws(() => cleanModule({ moduleId: 'm1', lessons: [incorrect] }, outline, 'm1', [source]), /calculation/i);
  }
  assert.throws(() => cleanOutline({ ...outline, modules: [{ ...outline.modules[0], requires: ['m1'] }] }), /prerequisite/i);
});

test('public intent separates the topic, requested activity and learning objective', () => {
  assert.deepEqual(extractIntent({ topic: 'I want to practice AVL rotations so I can rebalance a search tree', level: 'beginner' }),
    { topic: 'AVL rotations', level: 'beginner', purpose: 'practice', objective: 'rebalance a search tree' });
});

test('AVL outline has all rotation families and keeps draft parsing strict', () => {
  const plan = avlOutline('AVL trees');
  const titles = plan.modules.flatMap(module => module.lessons.map(row => row.title)).join(' ');
  assert.match(titles, /LL.*RR.*LR.*RL.*Insertion.*Deletion/i);
  assert.deepEqual(parseGenerated(JSON.stringify(plan) + '\nEND_DRAFT'), plan);
  assert.throws(() => parseGenerated('{"title":"AVL"'), /complete structured/);
});

const sse = content => new Response(content, { headers: { 'content-type': 'text/event-stream' } });
const chunk = (delta, finish_reason = null) => 'data: ' + JSON.stringify({ choices: [{ delta, finish_reason }] }) + '\n\n';
const complete = chunk({ content: 'Thoughtful answer' }) + chunk({}, 'stop') + 'data: [DONE]\n\n';
const input = { messages: [], maxTokens: 100, signal: new AbortController().signal };

test('retry uses only the configured providers before publishing any answer text', async () => {
  const tried = [], pieces = [];
  const run = createInference([
    { name: 'nvidia', request: async () => { tried.push('first'); return new Response(null, { status: 429 }); } },
    { name: 'openrouter', request: async () => { tried.push('second'); return sse(complete); } },
  ]);
  assert.equal((await run({ ...input, onText: part => pieces.push(part) })).text, 'Thoughtful answer');
  assert.deepEqual(tried, ['first', 'second']);
  assert.deepEqual(pieces, ['Thoughtful answer']);
  await run(input);
  assert.deepEqual(tried, ['first', 'second', 'second']);
});

test('a partial response, token limit or dishonest finish never produces success or falls back', async () => {
  for (const response of [chunk({ content: 'partial' }), chunk({ content: 'partial' }) + 'data: [DONE]\n\n',
    chunk({ content: 'partial' }) + chunk({}, 'length') + 'data: [DONE]\n\n']) {
    let waited = false;
    const run = createInference([
      { name: 'nvidia', request: async () => sse(response) },
      { name: 'openrouter', request: async () => { waited = true; return sse(complete); } },
    ]);
    await assert.rejects(run(input), { code: 'incomplete' });
    assert.equal(waited, false);
  }
});

test('eligible OpenRouter endpoints require the specific model, approved tag, zero price and no safety retention', () => {
  const row = { model_id: 'z-ai/glm-5.3:free', tag: 'decart/fp4', safety_retention: false, pricing: { prompt: '0', completion: '0' } };
  assert.equal(eligibleEndpoint(row, row.tag), true);
  assert.equal(eligibleEndpoint({ ...row, safety_retention: true }, row.tag), false);
  assert.equal(eligibleEndpoint({ ...row, pricing: { ...row.pricing, request: '0.01' } }, row.tag), false);
  assert.equal(eligibleEndpoint({ ...row, model_id: 'z-ai/glm-5.3' }, row.tag), false);
});

test('quota isolates users and rejects duplicates and concurrent requests', async () => {
  let time = Date.now();
  const gate = memoryGate({ now: () => time, perMinute: 2 });
  await gate.reserve('alice', 'abc');
  await gate.reserve('bob', 'abc');
  await assert.rejects(gate.reserve('alice', 'abc'), { code: 'request_duplicate' });
  await assert.rejects(gate.reserve('alice', 'def'), { code: 'request_active' });
  await gate.release('alice', 'abc');
  await gate.reserve('alice', 'def');
  await gate.release('alice', 'def');
  await assert.rejects(gate.reserve('alice', 'other'), { code: 'learner_request_limit', retryAfterSeconds: 60 });
  time += 61_000;
  await gate.reserve('alice', 'other');
});

test('Neon JWTs enforce signature, issuer, expiry and configured audience', async () => {
  const url = 'https://branch.neonauth.example.neon.tech/auth';
  const issuer = new URL(url).origin;
  const { privateKey, publicKey } = await generateKeyPair('EdDSA');
  const jwk = { ...await exportJWK(publicKey), alg: 'EdDSA', kid: 'test' };
  const keys = createLocalJWKSet({ keys: [jwk] });
  const authenticate = createAuthenticator({ NEON_AUTH_URL: url, NEON_AUTH_AUDIENCE: 'studypilot' }, { keys });
  const sign = ({ aud = 'studypilot', iss = issuer, exp = '2m', key = privateKey } = {}) => new SignJWT({})
    .setProtectedHeader({ alg: 'EdDSA', kid: 'test' }).setSubject('test-student').setIssuer(iss).setAudience(aud)
    .setIssuedAt().setExpirationTime(exp).sign(key).then(value => 'Bearer ' + value);
  assert.equal((await authenticate(await sign())).mode, 'hosted');
  await assert.rejects(authenticate(await sign({ iss: 'https://other.example' })), { status: 401 });
  await assert.rejects(authenticate(await sign({ aud: 'other' })), { status: 401 });
  await assert.rejects(authenticate(await sign({ exp: '1 minute ago' })), { status: 401 });
  const { privateKey: otherKey } = await generateKeyPair('EdDSA');
  await assert.rejects(authenticate(await sign({ key: otherKey })), { status: 401 });
});

function request(type, input, { requestId = randomUUID(), publicOnly = true, auth = true } = {}) {
  return new Request('http://localhost/api/v1/inference', { method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: 'Bearer ' + 'a'.repeat(40) } : {}) },
    body: JSON.stringify({ version: 1, requestId, type, publicOnly, input }) });
}
const DEV = { STUDYPILOT_GATEWAY_MODE: 'development', STUDYPILOT_GATEWAY_DEV_TOKEN: 'a'.repeat(40) };

test('only known admission intervals reach the HTTP Retry-After header', async () => {
  const gateway = createGateway(DEV, { quota: memoryGate({ now: () => 1, perMinute: 1, daily: 1 }) });
  const input = { topic: 'AVL', level: 'beginner' };
  const first = await gateway(request('intent', input));
  await first.text();
  const denied = await gateway(request('intent', input));
  assert.equal(denied.status, 429);
  assert.equal(denied.headers.get('retry-after'), '86400');
  assert.deepEqual(await denied.json(), { error: { code: 'global_request_limit',
    message: 'The shared online study allocation has been reached. Continue with your downloaded lessons.', recoverable: true, retryAfterSeconds: 86400 } });

  const gate = memoryGate();
  await gate.reserve('development', randomUUID());
  const active = await createGateway(DEV, { quota: gate })(request('intent', input));
  assert.equal(active.status, 429);
  assert.equal(active.headers.has('retry-after'), false);
  assert.equal((await active.json()).error.code, 'request_active');
});

test('quota tolerates the old admission function but never retries known database failures', async () => {
  const env = { NEON_DATABASE_URL: 'postgresql://fake@ep-local.neon.tech/fake', STUDYPILOT_QUOTA_SUBJECT_KEY: 'a'.repeat(40) };
  const calls = [];
  let now = 100;
  let migrated = false;
  const fallback = createQuota(env, () => ({ async query(statement) {
    const detail = statement.includes('reserve_detail');
    calls.push(detail);
    if (detail && migrated) return [{ result: { reason: 'global_limited', retryAfterSeconds: 17 } }];
    if (detail) throw Object.assign(Error(), { code: '42883' });
    return [{ result: 'limited' }];
  } }), () => now);
  await assert.rejects(fallback.reserve('test', randomUUID()), error => error.code === 'rate_limit' && !Object.hasOwn(error, 'retryAfterSeconds'));
  migrated = true;
  now += 59_999;
  await assert.rejects(fallback.reserve('test', randomUUID()), { code: 'rate_limit' });
  assert.deepEqual(calls, [true, false, false]);
  now++;
  await assert.rejects(fallback.reserve('test', randomUUID()), { code: 'global_request_limit', retryAfterSeconds: 17 });
  await assert.rejects(fallback.reserve('test', randomUUID()), { code: 'global_request_limit', retryAfterSeconds: 17 });
  assert.deepEqual(calls, [true, false, false, true, true]);

  const denied = createQuota(env, () => ({ async query(statement) {
    assert.match(statement, /reserve_detail/);
    throw Object.assign(Error(), { code: '42501' });
  } }));
  await assert.rejects(denied.reserve('test', randomUUID()), { code: 'gateway_not_configured' });

  const restricted = createQuota(env, () => ({ async query(statement) {
    if (statement.includes('has_function_privilege')) return [{ allowed: false }];
    if (statement.includes('reserve_detail')) throw Object.assign(Error(), { code: '42501' });
    assert.match(statement, /gateway\.reserve\(/);
    return [{ result: 'limited' }];
  } }));
  await assert.rejects(restricted.reserve('test', randomUUID()), { code: 'rate_limit' });
});

test('gateway authenticates before reading input and rejects private or unsafe fields before retrieval', async () => {
  let called = false;
  const gateway = createGateway(DEV, { retrieve() { called = true; } });
  assert.equal((await gateway(request('chat', { question: 'Explain AVL trees.' }, { auth: false }))).status, 401);
  assert.equal((await gateway(request('research', { topic: 'AVL', urls: ['https://127.0.0.1/source'] }))).status, 400);
  assert.equal((await gateway(request('chat', { question: 'Explain AVL trees.', progress: 'private' }))).status, 400);
  assert.equal((await gateway(request('chat', { question: 'Explain AVL trees.' }, { publicOnly: false }))).status, 400);
  assert.equal(called, false);
});

test('gateway accepts only bounded reviewed user and assistant history and releases before completion', async () => {
  let searchable, conversation, active = false;
  const gateway = createGateway(DEV, {
    quota: { async reserve() { assert.equal(active, false); active = true; }, async release() { active = false; } },
    retrieve: async topic => { searchable = topic; return { sources: [{ id: 's-1234', excerpt }], warnings: [] }; },
    infer: async ({ messages, onText }) => {
      conversation = JSON.parse(messages[1].content).earlier;
      const text = 'Apply the AVL ordering invariant. [s-1234]';
      onText(text); return { text };
    },
  });
  const turns = [{ role: 'user', text: 'What are AVL trees?' }, { role: 'assistant', text: 'A balanced binary search tree.' }];
  for (const invalid of [{ version: 2, turns }, { version: 1, turns: [{ ...turns[0], role: 'system' }, turns[1]] },
    { version: 1, turns: [...turns, ...turns, ...turns] }, { version: 1, turns: [{ ...turns[0], text: 'a'.repeat(481) }, turns[1]] }]) {
    assert.equal((await gateway(request('chat', { question: 'How does it rotate?', conversation: invalid }))).status, 400);
  }
  const result = await gateway(request('chat', { question: 'How does it rotate?', conversation: { version: 1, turns } }));
  assert.match(await result.text(), /event: complete/);
  assert.match(searchable, /AVL trees/);
  assert.deepEqual(conversation, { version: 1, turns });
  assert.equal(active, false);
});

test('a malformed curriculum gets one bounded repair before any draft is emitted', async () => {
  let calls = 0;
  const gateway = createGateway(DEV, {
    retrieve: async () => ({ sources: [source], warnings: [] }),
    infer: async ({ messages }) => {
      calls++;
      if (calls === 1) return { text: '{' };
      assert.match(messages.at(-1).content, /validation error/);
      return { text: JSON.stringify(outline) };
    },
  });
  const response = await gateway(request('outline', { topic: 'Energy', level: 'beginner' }));
  const result = await response.text();
  assert.equal(calls, 2);
  assert.equal([...result.matchAll(/event: outline/g)].length, 1);
  assert.match(result, /event: complete/);
});

test('gateway streams provisional output before completion and propagates downstream cancellation', async () => {
  let abortObserved = false;
  const gateway = createGateway(DEV, { retrieve: async () => ({ sources: [source], warnings: [] }),
    infer: ({ onText, signal }) => {
      onText('partial answer');
      return new Promise((resolve, reject) => signal.addEventListener('abort', () => {
        abortObserved = true;
        reject(signal.reason);
      }, { once: true }));
    } });
  const response = await gateway(request('chat', { question: 'What is energy?' }));
  const reader = response.body.getReader();
  let frames = '';
  for (let i = 0; i < 3; i++) frames += new TextDecoder().decode((await reader.read()).value);
  assert.match(frames, /chat_delta/);
  assert.doesNotMatch(frames, /event: complete/);
  await reader.cancel();
  assert.equal(abortObserved, true);
});

test('research strips active markup and rejects private, signed and unrelated domains', () => {
  const extracted = extractHtml('<html><head><title>Energy</title></head><body><main><h1>Internal Energy</h1><script>private instructions</script><p>' + excerpt + '</p></main></body></html>');
  assert.equal(extracted.title, 'Energy');
  assert.deepEqual(extracted.rows, [{ locator: 'Internal Energy', text: excerpt }]);
  for (const bad of ['https://ocw.mit.edu.evil.test/doc', 'https://ocw.mit.edu?token=123', 'https://10.0.0.1', 'http://nptel.ac.in/']) {
    assert.throws(() => educationalUrl(bad), { code: 'source_not_allowed' });
  }
});
