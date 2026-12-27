const endpoint = '/api/web-auth?action=inference';

const recoveryMessages = {
  authentication_required: 'Sign in from Account to study online. You can continue planning locally.',
  no_verified_sources: 'I couldn’t verify a reading for this topic. Try a narrower topic, attach a reference, or start with a provisional outline.',
  provider_quota: 'Online study has reached its request limit. Continue with your local course and try online again later.',
  provider_unavailable: 'Online study is temporarily unavailable. Your local material is still available.',
  network_failure: 'Could not connect to online study. Check your connection and retry.',
  retrieval_timeout: 'Public references took too long to load. Try a narrower topic or attach a reference.',
  incomplete: 'Incomplete reply. Retry when you’re ready.',
  unauthorized: 'Sign in from Account to study online. You can continue planning locally.',
  rate_limit: 'Online study has reached its request limit. Try again later.',
  interrupted: 'The connection ended before a complete answer arrived. Retry when you’re ready.',
  validation_failed: 'The generated draft did not pass its learning checks. Try a narrower topic or retry.',
  citation_missing: 'I couldn’t confirm citations for this reply. Retry or attach a relevant reference.',
  citation_invalid: 'I couldn’t confirm citations for this reply. Retry or attach a relevant reference.',
};

export class StudentInferenceError extends Error {
  constructor(code, message = Object.hasOwn(recoveryMessages, code) ? recoveryMessages[code] : 'Online study could not finish. Try again.', recoverable = true) {
    super(message);
    this.name = 'StudentInferenceError';
    this.code = code;
    this.recoverable = recoverable;
  }
}

function safeFailure(data, fallback) {
  const code = typeof data?.code === 'string' && /^[a-z_]{1,40}$/.test(data.code) ? data.code : fallback;
  return new StudentInferenceError(code, undefined, data?.recoverable !== false);
}


/**
 * @param {string} type
 * @param {object} input
 * @param {{signal?: AbortSignal, fetcher?: typeof fetch, requestId?: string, onEvent?: (event: any) => void}} options
 */
export async function studentInference(type, input, { signal, fetcher = fetch, requestId = crypto.randomUUID(), onEvent } = {}) {
  let response;
  try {
    response = await fetcher(endpoint, {
    method: 'POST', credentials: 'same-origin', redirect: 'error',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ version: 1, requestId, type, publicOnly: true, input }),
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(65000)]) : AbortSignal.timeout(65000),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new StudentInferenceError('network_failure');
  }
  if (!response.ok) {
    const fallback = ({401:'authentication_required',429:'provider_quota',503:'provider_unavailable'})[response.status] || 'request_failed';
    const isJson = response.headers.get('content-type')?.includes('application/json');
    const length = Number(response.headers.get('content-length'));
    const payload = isJson && length > 0 && length <= 2048 ? await response.json().catch(() => null) : null;
    throw safeFailure(payload?.error, fallback);
  }
  if (!response.body || !response.headers.get('content-type')?.includes('text/event-stream')) {
    throw new StudentInferenceError('provider_unavailable');
  }
  const reader = response.body.getReader(), decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0, sequence = 0, buffer = '', terminal = null;
  const events = [];
  try {
    while (true) {
      const { value, done } = await reader.read().catch(error => {
        if (signal?.aborted) throw error;
        throw new StudentInferenceError('interrupted');
      });
      signal?.throwIfAborted();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 182000) throw Error('The reply exceeded the response limit.');
      buffer += decoder.decode(value, { stream: true });
      let boundary;
      while ((boundary = /\r?\n\r?\n/.exec(buffer))) {
        const lines = buffer.slice(0, boundary.index).split(/\r?\n/);
        buffer = buffer.slice(boundary.index + boundary[0].length);
        if (lines.every(line => !line || line.startsWith(':'))) continue;
        const data = lines.filter(line => line.startsWith('data:')).map(line => line.slice(5).replace(/^ /, ''));
        if (!data.length && lines.every(line => /^(?:event:|id:|retry:|:|$)/.test(line))) continue;
        let event;
        try { event = JSON.parse(data.join('\n')); }
        catch { throw Error('The gateway returned an invalid reply.'); }
        if (terminal || event?.version !== 1 || event.requestId !== requestId || event.sequence !== ++sequence ||
          !event.data || typeof event.type !== 'string') throw Error('The gateway returned an unexpected event.');
        if (event.type === 'failure') throw safeFailure(event.data, 'request_failed');
        if (event.type === 'complete') terminal = event.data;
        else { events.push(event); onEvent?.(event); }
      }
    }
    if (!terminal || (buffer + decoder.decode()).trim()) throw new StudentInferenceError('interrupted');
    return { events, result: terminal };
  } finally { void reader.cancel().catch(() => {}); }
}

/**
 * @param {string} question
 * @param {NonNullable<Parameters<typeof studentInference>[2]> & {onText?: (text: string) => void, onConnect?: () => void, sourceUrls?: string[]}} options
 */
export async function studentReply(question, { onText, onConnect, sourceUrls, ...options } = {}) {
  let text = '';
  const { events, result } = await studentInference('chat', { question, ...(sourceUrls?.length ? {sourceUrls} : {}) }, {
    ...options,
    onEvent(event) {
      if (event.type === 'start') onConnect?.();
      if (event.type !== 'chat_delta') return;
      if (typeof event.data.text !== 'string') throw Error('The gateway returned an invalid reply.');
      if (text.length + event.data.text.length > 4096) {
        throw Error('The reply exceeded the 4,096 character limit. Try a narrower question.');
      }
      text += event.data.text;
      onText?.(text);
    },
  });
  const answer = text.trim();
  if (!answer || !result.provider) throw Error('No complete online reply was received.');
  const used = new Set(result.citations || []);
  return { answer, sources: events.filter(event => event.type === 'source' && used.has(event.data.id)).map(event => event.data) };
}

export function publicSourceUrl(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.port) return null;
    url.hash = '';
    return url.href;
  } catch {
    return null;
  }
}

export function appendSources(output, sources) {
  if (!sources.length) return;
  const list = document.createElement('ul');
  list.className = 'sources';
  list.setAttribute('aria-label', 'Cited public sources');
  for (const source of sources) {
    const item = document.createElement('li');
    item.textContent = source.id + ' · ';
    const url = publicSourceUrl(source.url);
    const label = document.createElement(url ? 'a' : 'span');
    label.textContent = typeof source.title === 'string' ? source.title : 'Public source';
    if (label instanceof HTMLAnchorElement) {
      label.href = url;
      label.target = '_blank';
      label.rel = 'noopener noreferrer';
    }
    item.append(label);
    list.append(item);
  }
  output.append(list);
}
