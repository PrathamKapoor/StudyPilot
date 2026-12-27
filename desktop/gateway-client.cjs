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
  let response;
  try {
    response = await fetcher(url, { method: 'POST', redirect: 'error',
      headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), 'Content-Type': 'application/json' }, body: data,
      signal: AbortSignal.any([signal, AbortSignal.timeout(60_000)]),
    });
  } catch {
    return { type: 'failure', data: { code: signal.aborted ? 'cancelled' : 'gateway_unavailable',
      message: signal.aborted ? 'Request cancelled.' : 'The gateway could not be reached.', recoverable: true } };
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const duplicate = body?.error?.code !== 'request_active';
    const active = body?.error?.code === 'request_active';
    const codes = { 401: body?.error?.code === 'unauthorized' ? ['unauthorized', 'Sign in again.'] : ['gateway_unavailable', 'The gateway is behind an additional access check.'],
      409: duplicate ? ['request_duplicate', 'Generate a new request ID.']
      : ['request_active', 'The previous request is still closing. Try again shortly.'],
      429: active ? ['request_active', 'The previous request is still closing. Try again shortly.'] : ['rate_limit', 'Wait before trying again.'],
      400: ['invalid_request', 'Review the gateway request.'] };
    const [code, message] = codes[response.status] || ['gateway_unavailable', 'Online inference is unavailable.'];
    return { type: 'failure', data: { code, message, recoverable: response.status !== 400 } };
  }
  if (!response.body || !response.headers.get('content-type')?.includes('text/event-stream')) throw Error('The gateway did not return a stream.');
  const reader = response.body.getReader(), decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0, pending = '', frame = [], sequence = 0, completion = null;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        pending += decoder.decode();
        if (pending.trim() || frame.length) throw Error('The gateway returned an incomplete event.');
        if (!completion) throw Error('The gateway closed before reporting a result.');
        emit(completion);
        return completion;
      }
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
        if (completion) throw Error('The gateway returned an event after completion.');
        if (!event || event.version !== 1 || event.requestId !== envelope.requestId.toLowerCase()
          || event.sequence !== ++sequence || typeof event.type !== 'string' || !event.data) throw Error('The gateway returned an invalid event.');
        if (event.type === 'complete') completion = event;
        else emit(event);
        if (event.type === 'failure') return event;
      }
    }
  } finally { await reader.cancel().catch(() => {}); }
}

async function probeGateway(url, fetcher = fetch) {
  if (!url) return 'offline';
  try {
    const response = await fetcher(url, { method: 'POST', redirect: 'error', headers: { 'Content-Type': 'application/json' },
      body: '{}', signal: AbortSignal.timeout(5000) });
    const body = await response.json().catch(() => null);
    return response.status === 401 && body?.error?.code === 'unauthorized' ? 'authentication_required' : 'gateway_unavailable';
  } catch { return 'gateway_unavailable'; }
}

module.exports = { configureGateway, gatewayRequest, probeGateway };
