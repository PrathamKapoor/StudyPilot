'use strict';

function configureGateway(value) {
  if (!value) return null;
  const url = new URL(value);
  const local = url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname);
  if ((!local && url.protocol !== 'https:') || url.username || url.password || url.port && !local || url.search || url.hash
    || url.pathname !== '/api/v1/inference') throw Error('Invalid StudyPilot gateway URL.');
  return url.href;
}

const capacityMessages = {
  global_request_limit: 'The shared online study allocation has been reached.',
  learner_request_limit: 'Too many recent requests. Continue with your downloaded lessons while you wait.',
  request_active: 'Your previous request is still finishing.',
  rate_limit: 'Online study is temporarily busy. Continue with your downloaded lessons while you wait.',
  provider_quota: "Today's online study allocation has been reached.",
  provider_throttled: 'Online study is temporarily busy.',
  provider_cooldown: 'Online study is temporarily busy.',
  capacity_request_too_large: 'This request is too large for the available online study allocation. Try a smaller topic.',
};

function retryDelay(value, header) {
  const numeric = typeof header === 'string' && /^\d+$/.test(header) ? Number(header) : NaN;
  const seconds = Number.isInteger(value) ? value : Number.isFinite(numeric) ? numeric
    : Math.ceil((Date.parse(header) - Date.now()) / 1000);
  return Number.isSafeInteger(seconds) && seconds > 0 && seconds <= 86_400 ? seconds : undefined;
}

function capacityFailure(code, value, header) {
  const retryAfterSeconds = retryDelay(value, code === 'rate_limit' ? null : header);
  const message = capacityMessages[code];
  if (!retryAfterSeconds) return { code, message, recoverable: true };
  const [amount, unit] = retryAfterSeconds < 60 ? [retryAfterSeconds, 'second']
    : retryAfterSeconds < 3600 ? [Math.ceil(retryAfterSeconds / 60), 'minute']
      : [Math.ceil(retryAfterSeconds / 3600), 'hour'];
  const wait = amount + ' ' + unit + (amount === 1 ? '' : 's');
  return { code, message: `${message} Try again in about ${wait}.`, recoverable: true, retryAfterSeconds };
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
    const reason = body?.error?.code;
    if (Object.hasOwn(capacityMessages, reason) || response.status === 429) {
      const code = Object.hasOwn(capacityMessages, reason) ? reason : 'rate_limit';
      return { type: 'failure', data: capacityFailure(code, body?.error?.retryAfterSeconds, response.headers.get('Retry-After')) };
    }
    const codes = { 401: body?.error?.code === 'unauthorized' ? ['unauthorized', 'Sign in again.'] : ['gateway_unavailable', 'The gateway is behind an additional access check.'],
      409: ['request_duplicate', 'This request was already received. Review before submitting it again.'],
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
        if (event.type === 'failure' && Object.hasOwn(capacityMessages, event.data.code)) {
          event.data = capacityFailure(event.data.code, event.data.retryAfterSeconds);
        }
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
