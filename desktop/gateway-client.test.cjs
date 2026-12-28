'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {gatewayRequest} = require('./gateway-client.cjs');

const requestId = '12345678-1234-4234-8234-123456789abc';
const envelope = {version:1, publicOnly:true, requestId};
const event = (sequence, type) => ({version:1, requestId, sequence, type, data:{}});
const frame = item => 'data: ' + JSON.stringify(item) + '\n\n';
function response(items) {
  return new Response(items.map(frame).join(''), {headers:{'content-type':'text/event-stream'}});
}

test('desktop releases completion only after a clean stream end', async () => {
  const emitted = [];
  const result = await gatewayRequest('https://example.test', envelope, {
    signal:new AbortController().signal, emit:event => emitted.push(event.type),
    fetcher:async () => response([event(1,'chat_delta'),event(2,'complete')]),
  });
  assert.equal(result.type, 'complete');
  assert.deepEqual(emitted, ['chat_delta','complete']);
});

test('desktop rejects a failure after completion without emitting success', async () => {
  const emitted = [];
  await assert.rejects(gatewayRequest('https://example.test', envelope, {
    signal:new AbortController().signal, emit:event => emitted.push(event.type),
    fetcher:async () => response([event(1,'chat_delta'),event(2,'complete'),event(3,'failure')]),
  }), /after completion/);
  assert.deepEqual(emitted, ['chat_delta']);
});

test('desktop preserves the admission reason and a verified retry estimate', async () => {
  const result = await gatewayRequest('https://example.test', envelope, {
    signal: new AbortController().signal, emit: () => {},
    fetcher: async () => Response.json({ error: { code: 'request_active', retryAfterSeconds: 7 } }, { status: 429 }),
  });
  assert.deepEqual(result.data, { code: 'request_active', recoverable: true, retryAfterSeconds: 7,
    message: 'Your previous request is still finishing. Try again in about 7 seconds.' });
});

test('desktop shows allocation exhaustion without inventing a retry estimate', async () => {
  const emitted = [];
  const failure = { ...event(1, 'failure'), data: { code: 'provider_quota', recoverable: true } };
  const result = await gatewayRequest('https://example.test', envelope, {
    signal: new AbortController().signal, emit: value => emitted.push(value), fetcher: async () => response([failure]),
  });
  assert.deepEqual(result.data, { code: 'provider_quota', recoverable: true,
    message: "Today's online study allocation has been reached." });
  assert.deepEqual(emitted, [result]);
});
