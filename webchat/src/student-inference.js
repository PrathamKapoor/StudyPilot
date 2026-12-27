const endpoint = '/api/web-auth?action=inference';

/**
 * @param {string} type
 * @param {object} input
 * @param {{signal?: AbortSignal, fetcher?: typeof fetch, requestId?: string, onEvent?: (event: any) => void}} options
 */
export async function studentInference(type, input, { signal, fetcher = fetch, requestId = crypto.randomUUID(), onEvent } = {}) {
  const response = await fetcher(endpoint, {
    method: 'POST', credentials: 'same-origin', redirect: 'error',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ version: 1, requestId, type, publicOnly: true, input }),
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(65000)]) : AbortSignal.timeout(65000),
  });
  if (response.status === 401) throw Error('Sign in from Account to study online. Local evidence and recall are available.');
  if (response.status === 503) throw Error('Online study is temporarily unavailable. Try again shortly.');
  if (response.status === 429) throw Error('Online study has reached its request limit. Try again shortly.');
  if (!response.ok || !response.body || !response.headers.get('content-type')?.includes('text/event-stream')) {
    throw Error('Online inference is unavailable. Your local material is still available.');
  }
  const reader = response.body.getReader(), decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0, sequence = 0, buffer = '', terminal = null;
  const events = [];
  try {
    while (true) {
      const { value, done } = await reader.read();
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
        if (event.type === 'failure') throw Error(event.data.message || 'Online inference is unavailable.');
        if (event.type === 'complete') terminal = event.data;
        else { events.push(event); onEvent?.(event); }
      }
    }
    if (!terminal || (buffer + decoder.decode()).trim()) throw Error('The reply ended before it was complete.');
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
