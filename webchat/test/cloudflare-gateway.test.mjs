import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createGateway } from '../server/gateway/handler.js';
import { createInference, GatewayError, makeProviders } from '../server/gateway/providers.js';
import { CLOUDFLARE_MODEL } from '../server/gateway/cloudflare.js';

const env = { STUDYPILOT_GATEWAY_MODE: 'production', STUDYPILOT_STUDENT_PROVIDER: 'cloudflare',
  STUDYPILOT_CLOUDFLARE_FREE_CONFIRMED: '1', VERCEL_ENV: 'preview', CLOUDFLARE_AI_MODEL: CLOUDFLARE_MODEL,
  CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(32), CLOUDFLARE_API_TOKEN: 'b'.repeat(32) };
const source = { id: 's-energy', excerpt: 'Energy is transferred as heat or work in a closed system.' };
const outline = { title: 'Energy', modules: [{ id: 'm1', title: 'Energy transfer',
  objective: 'Explain energy transfer.', requires: [], lessons: [{ id: 'l1', title: 'Heat and work',
    objective: 'Describe heat and work.', minutes: 20 }] }] };
const responseStream = text => new Response([
  { model: CLOUDFLARE_MODEL, choices: [{ delta: { content: text }, finish_reason: 'stop' }] },
  { model: CLOUDFLARE_MODEL, choices: [], usage: { prompt_tokens: 120, completion_tokens: 65, total_tokens: 185 } },
].map(row => `data: ${JSON.stringify(row)}\n\n`).join('') + 'data: [DONE]\n\n',
{ headers: { 'content-type': 'text/event-stream' } });

function setup({ reply = 'Energy can transfer as heat. [s-energy]', exhausted = false, upstream = false } = {}) {
  const log = [], requests = [];
  const quota = {
    async reserve(subject, id) { log.push(['reserve', subject, id]); },
    async release(subject, id) { log.push(['release', subject, id]); },
    meter(subject, type) {
      log.push(['meter', subject, type]);
      return {
        async reserve(amount) {
          log.push(['hold', amount]);
          if (exhausted) throw new GatewayError('provider_quota', 'Allocation exhausted.', { status: 429, recoverable: true });
          return 'lease';
        },
        async reconcile(lease, amount) { log.push(['reconcile', lease, amount]); },
      };
    },
  };
  const infer = createInference(makeProviders(env, async (url, options) => {
    requests.push({ url, options, body: JSON.parse(options.body) });
    log.push(['dispatch']);
    return upstream ? new Response(null, { status: 429, headers: { 'Retry-After': '90' } }) : responseStream(reply);
  }));
  const gateway = createGateway(env, {
    authorize: async authorization => {
      if (authorization !== 'Bearer synthetic') throw new GatewayError('unauthorized', 'Unauthorized.', { status: 401 });
      return { mode: 'hosted', subject: 'student-1' };
    }, quota, infer,
    retrieve: async () => ({ sources: [source], warnings: [] }),
  });
  return { gateway, log, requests };
}

function request(type, input, auth = true) {
  const requestId = randomUUID();
  return { requestId, request: new Request('http://localhost/api/v1/inference', { method: 'POST',
    headers: { 'content-type': 'application/json', ...(auth ? { authorization: 'Bearer synthetic' } : {}) },
    body: JSON.stringify({ version: 1, requestId, type, publicOnly: true, input }) }) };
}
async function events(response, requestId) {
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /text\/event-stream/);
  const rows = (await response.text()).trim().split('\n\n').map(frame => {
    const [event, data] = frame.split('\n');
    const row = JSON.parse(data.slice(6));
    assert.equal(event, `event: ${row.type}`);
    return row;
  });
  rows.forEach((row, index) => {
    assert.equal(row.version, 1);
    assert.equal(row.requestId, requestId);
    assert.equal(row.sequence, index + 1);
  });
  return rows;
}

test('authenticated chat streams cited output through Cloudflare and reconciles usage', async () => {
  const { gateway, log, requests } = setup();
  const denied = request('chat', { question: 'What is energy?' }, false);
  assert.equal((await gateway(denied.request)).status, 401);
  assert.equal(requests.length, 0);
  const input = request('chat', { question: 'What is energy?' });
  const rows = await events(await gateway(input.request), input.requestId);
  assert.deepEqual(rows.map(row => row.type), ['start', 'source', 'chat_delta', 'complete']);
  assert.equal(rows[2].data.text, 'Energy can transfer as heat. [s-energy]');
  assert.deepEqual(rows[3].data.citations, ['s-energy']);
  assert.equal(rows[3].data.provider, 'cloudflare');
  assert.equal(rows[3].data.model, CLOUDFLARE_MODEL);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].body.stream, true);
  assert.equal(requests[0].body.model, CLOUDFLARE_MODEL);
  assert.deepEqual(log.map(item => item[0]), ['reserve', 'meter', 'hold', 'dispatch', 'reconcile', 'release']);
  assert.deepEqual(log[0], ['reserve', 'student-1', input.requestId]);
  assert.deepEqual(log[1], ['meter', 'student-1', 'chat']);
  assert.ok(log[2][1] > 4);
  assert.deepEqual(log[4], ['reconcile', 'lease', 4]);
  assert.deepEqual(log[5], ['release', 'student-1', input.requestId]);
});

test('structured curriculum is validated before its draft is emitted', async () => {
  const { gateway, requests, log } = setup({ reply: JSON.stringify(outline) });
  const input = request('outline', { topic: 'Energy', level: 'beginner' });
  const rows = await events(await gateway(input.request), input.requestId);
  assert.deepEqual(rows.map(row => row.type), ['start', 'source', 'outline', 'complete']);
  assert.deepEqual(rows[2].data, { draft: outline, reviewRequired: true });
  assert.equal(rows[3].data.reviewRequired, true);
  assert.equal(rows[3].data.provider, 'cloudflare');
  const format = requests[0].body.response_format;
  assert.equal(format.type, 'json_schema');
  assert.equal(format.json_schema.strict, true);
  assert.deepEqual(format.json_schema.schema.required, ['title', 'modules']);
  assert.equal(format.json_schema.schema.additionalProperties, false);
  assert.deepEqual(log[1], ['meter', 'student-1', 'outline']);
  assert.deepEqual(log.at(-2), ['reconcile', 'lease', 4]);
  assert.equal(log.at(-1)[0], 'release');
});

test('allocation exhaustion and upstream quota errors terminate without completion', async () => {
  for (const upstream of [false, true]) {
    const { gateway, log, requests } = setup({ exhausted: !upstream, upstream });
    const input = request('chat', { question: 'What is energy?' });
    const rows = await events(await gateway(input.request), input.requestId);
    assert.deepEqual(rows.map(row => row.type), ['start', 'source', 'failure']);
    assert.equal(rows.at(-1).data.code, upstream ? 'provider_throttled' : 'provider_quota');
    assert.equal(rows.at(-1).data.retryAfterSeconds, upstream ? 90 : undefined);
    assert.equal(rows.at(-1).data.recoverable, true);
    assert.equal(requests.length, upstream ? 1 : 0);
    assert.equal(log.some(row => row[0] === 'reconcile'), false);
    assert.deepEqual(log.at(-1), ['release', 'student-1', input.requestId]);
  }
});

test('the provider circuit reports the remaining upstream delay without redispatch', async () => {
  let clock = 60_000;
  let requests = 0;
  const infer = createInference([{ name: 'cloudflare', request() {
    requests++;
    return new Response(null, { status: 429, headers: { 'Retry-After': '90' } });
  } }], { now: () => clock });
  const input = { messages: [], maxTokens: 100, signal: new AbortController().signal };
  await assert.rejects(infer(input), { code: 'provider_throttled', retryAfterSeconds: 90 });
  clock += 30_000;
  await assert.rejects(infer(input), { code: 'provider_cooldown', retryAfterSeconds: 60 });
  assert.equal(requests, 1);
});
