'use strict';

function configureGateway(value) {
  if (!value) return null;
  const url = new URL(value);
  const local = url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname);
  if ((!local && url.protocol !== 'https:') || url.username || url.password || url.port && !local || url.search || url.hash
    || url.pathname !== '/api/v1/inference') throw Error('Invalid StudyPilot gateway URL.');
  return url.href;
}

async function gatewayRequest(url, envelope, { token, signal, emit, fetcher = fetch }) {
  if (!envelope || envelope.version !== 1 || envelope.publicOnly !== true
    || typeof envelope.requestId !== 'string') throw Error('Review the public gateway request first.');
  const data = JSON.stringify(envelope);
  if (Buffer.byteLength(data) > 32000) throw Error('The gateway request is too large.');
  const response = await fetcher(url, { method: 'POST', redirect: 'error',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: data,
    signal: AbortSignal.any([signal, AbortSignal.timeout(60_000)]),
  });
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    const codes = { 401: ['unauthorized', 'Sign in again.'], 409: ['request_duplicate', 'Generate a new request ID.'],
      429: ['rate_limit', 'Wait before trying again.'], 400: ['invalid_request', 'Review the gateway request.'] };
    const [code, message] = codes[response.status] || ['gateway_unavailable', 'Online inference is unavailable.'];
    return { type: 'failure', data: { code, message, recoverable: response.status !== 400 } };
  }
  if (!response.body || !response.headers.get('content-type')?.includes('text/event-stream')) throw Error('The gateway did not return a stream.');
  const reader = response.body.getReader(), decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0, pending = '', frame = [], sequence = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) throw Error('The gateway closed before reporting a result.');
      bytes += value.byteLength;
      if (bytes > 182000) throw Error('The gateway exceeded its response limit.');
      pending += decoder.decode(value, { stream: true });
      let end;
      while ((end = pending.indexOf('\n')) >= 0) {
        const line = pending.slice(0, end).replace(/\r$/, '');
        pending = pending.slice(end + 1);
        if (line.startsWith('data:')) frame.push(line.slice(5).trimStart());
        if (line.length || !frame.length) continue;
        const event = JSON.parse(frame.join('\n'));
        frame = [];
        if (!event || event.version !== 1 || event.requestId !== envelope.requestId.toLowerCase()
          || event.sequence !== ++sequence || typeof event.type !== 'string' || !event.data) throw Error('The gateway returned an invalid event.');
        emit(event);
        if (event.type === 'failure' || event.type === 'complete') return event;
      }
    }
  } finally { await reader.cancel().catch(() => {}); }
}

module.exports = { configureGateway, gatewayRequest };
