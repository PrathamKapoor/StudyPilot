const endpoint = '/api/web-auth?action=inference';

/**
 * @param {string} type
 * @param {object} input
 * @param {{signal?: AbortSignal, fetcher?: typeof fetch, requestId?: string}} options
 */
export async function studentInference(type, input, { signal, fetcher = fetch, requestId = crypto.randomUUID() } = {}) {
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
        else events.push(event);
      }
    }
    if (!terminal || (buffer + decoder.decode()).trim()) throw Error('The reply ended before it was complete.');
    return { events, result: terminal };
  } finally { void reader.cancel().catch(() => {}); }
}

export async function studentReply(question, options) {
  const { events, result } = await studentInference('chat', { question }, options);
  const chunks = events.filter(e => e.type === 'chat_delta').map(e => e.data.text);
  if (chunks.some(text=>typeof text!=='string')) throw Error('The gateway returned an invalid reply.');
  const answer = chunks.join('').trim();
  if (answer.length > 4096) throw Error('The reply exceeded the 4,096 character limit. Try a narrower question.');
  if (!answer || !result.provider) throw Error('No complete online reply was received.');
  return { answer, sources: events.filter(event => event.type === 'source').map(event => event.data) };
}
