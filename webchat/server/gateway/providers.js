import { cloudflareProvider } from './cloudflare.js';
import { NVIDIA_MODEL, OPENROUTER_MODEL } from '../openrouter-planner.js';

const GPU = 'https://integrate.api.nvidia.com/v1/chat/completions';
const ROUTER = 'https://openrouter.ai/api/v1';
const CEILING = 180000;
const secret = /-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----|\b(?:ghp_|github_pat_|sk-|nvapi-)[A-Za-z0-9_-]{15,}|\b(?:password|api[_ -]?key|access[_ -]?token)\s*[:=]\s*\S{12,}/i;
export const publicText = (value, max) => typeof value === 'string' && value.trim()
  && value.length <= max && Buffer.byteLength(value) <= max * 3 && !value.includes('\0') && !secret.test(value);

export class GatewayError extends Error {
  constructor(code, message, { status = 502, recoverable = false, failover = false, retryAfterSeconds = undefined } = {}) {
    super(message);
    Object.assign(this, { code, status, recoverable, failover });
    if (Number.isInteger(retryAfterSeconds) && retryAfterSeconds > 0 && retryAfterSeconds <= 86400) {
      this.retryAfterSeconds = retryAfterSeconds;
    }
  }
}
const upstream = (code, message) => new GatewayError(code, message, { recoverable: true, failover: true });
const incomplete = message => new GatewayError('incomplete', message, { recoverable: true });

export function eligibleEndpoint(row, tag) {
  if (row?.model_id !== OPENROUTER_MODEL || row.tag !== tag || row.safety_retention !== false) return false;
  const prices = row.pricing;
  return !!prices && ['prompt', 'completion'].every(key => Object.hasOwn(prices, key))
    && Object.values(prices).every(value => (typeof value === 'number' || typeof value === 'string')
      && /^0(?:\.0+)?$/.test(String(value)));
}

async function readLimited(response, limit) {
  if (!response.body) throw Error('Response missing.');
  const reader = response.body.getReader(), parts = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(parts).toString('utf8');
      bytes += value.length;
      if (bytes > limit) throw Error('Response limit exceeded.');
      parts.push(Buffer.from(value));
    }
  } finally { await reader.cancel().catch(() => {}); }
}

export function makeProviders(env, fetcher = fetch) {
  if (env.STUDYPILOT_STUDENT_PROVIDER === 'cloudflare') {
    const provider = cloudflareProvider(env, fetcher);
    return provider ? [provider] : [];
  }
  const list = [];
  if (env.STUDYPILOT_GATEWAY_MODE === 'development' && env.NVIDIA_API_KEY) {
    list.push({ name: 'nvidia', model: NVIDIA_MODEL,
      request: (messages, maxTokens, signal, structured) => fetcher(GPU, {
        method: 'POST', redirect: 'error', signal, headers: headers(env.NVIDIA_API_KEY),
        body: JSON.stringify({ model: NVIDIA_MODEL, messages, stream: true, max_tokens: maxTokens,
          temperature: 0.2, reasoning_effort: 'none', chat_template_kwargs: { enable_thinking: false },
          ...(structured ? { response_format: { type: 'json_object' } } : {}) }),
      }),
    });
  }
  const tag = env.STUDYPILOT_OPENROUTER_FREE_ENDPOINT;
  if (env.OPENROUTER_API_KEY && typeof tag === 'string' && /^[a-z0-9-]+(?:\/[a-z0-9-]+)?$/.test(tag)) {
    let validUntil = 0;
    list.push({ name: 'openrouter', model: OPENROUTER_MODEL,
      async request(messages, maxTokens, signal, structured) {
        if (Date.now() >= validUntil) {
          try {
            const meta = await fetcher(ROUTER + '/endpoints/zdr', {
              headers: headers(env.OPENROUTER_API_KEY), redirect: 'error',
              signal: AbortSignal.any([signal, AbortSignal.timeout(7000)]),
            });
            if (!meta.ok) { await meta.body?.cancel().catch(() => {}); throw Error(); }
            const catalog = JSON.parse(await readLimited(meta, 4_000_000));
            if (!catalog.data?.some(row => eligibleEndpoint(row, tag))) throw Error();
            validUntil = Date.now() + 60_000;
          } catch {
            throw new GatewayError('privacy_route_unavailable', 'No approved free, zero-retention endpoint is available.', { status: 503, recoverable: true });
          }
        }
        return fetcher(ROUTER + '/chat/completions', {
          method: 'POST', redirect: 'error', signal, headers: headers(env.OPENROUTER_API_KEY),
          body: JSON.stringify({ model: OPENROUTER_MODEL, messages, stream: true, max_tokens: maxTokens,
            reasoning: { effort: 'low', exclude: true }, ...(structured ? { stop: ['\nEND_DRAFT'] } : {}),
            provider: { only: [tag], allow_fallbacks: false,
              data_collection: 'deny', zdr: true, require_parameters: true, max_price: { prompt: 0, completion: 0, request: 0 } } }),
        });
      },
    });
  }
  return list;
}
const headers = key => ({ Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' });

export async function readCompletion(response, onText, signal, expectedModel, onUsage, requireModel = false, byteLimit = CEILING) {
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    if (response.status === 429) {
      const header = response.headers.get('retry-after');
      const retryAfterSeconds = /^\d+$/.test(header ?? '') ? Number(header)
        : /^[A-Z][a-z]{2}, /.test(header ?? '') ? Math.ceil((Date.parse(header) - Date.now()) / 1000) : undefined;
      throw new GatewayError('provider_throttled', 'Online study is temporarily busy. You can continue with your downloaded lessons.',
        { status: 429, recoverable: true, failover: true, retryAfterSeconds });
    }
    if (response.status >= 500 || response.status === 408) throw upstream('provider_unavailable', 'The model service is temporarily unavailable.');
    throw new GatewayError('provider_rejected', 'The configured model rejected the request.');
  }
  if (!response.body || !response.headers.get('content-type')?.toLowerCase().includes('text/event-stream')) {
    await response.body?.cancel().catch(() => {});
    throw upstream('provider_protocol', 'The model did not return a stream.');
  }
  const reader = response.body.getReader(), decoder = new TextDecoder('utf-8', { fatal: true });
  let buffer = '', frame = [], output = '', finish = null, ended = false, size = 0, modelSeen = false, usage;
  const acceptedModels = new Set([expectedModel, expectedModel?.replace(/:free$/, '')]);
  // The development endpoint returned this exact internal ID for the pinned NVIDIA request.
  if (expectedModel === NVIDIA_MODEL) acceptedModels.add('private/nvidia/nemotron-3.5-super-120b-a12b');
  if (expectedModel === OPENROUTER_MODEL) {
    acceptedModels.add('z-ai/glm-5.3-20260816:free');
    acceptedModels.add('z-ai/glm-5.3-20260816');
  }
  function dispatch() {
    const payload = frame.join('\n');
    frame = [];
    if (!payload) return;
    if (payload === '[DONE]') { ended = true; return; }
    let message;
    try { message = JSON.parse(payload); }
    catch { throw incomplete('The model stream could not be decoded.'); }
    if (!message || typeof message !== 'object' || message.error) throw incomplete('The model stream ended with an error.');
    if (message.model && expectedModel && !acceptedModels.has(message.model)) {
      throw new GatewayError('provider_model_changed', 'The service returned a different model.');
    }
    if (message.model === expectedModel && expectedModel) modelSeen = true;
    if (message.usage) usage = message.usage;
    const choice = message.choices?.[0];
    if (!choice) return;
    if (finish) {
      // Workers AI repeats the terminal marker with an empty delta.
      if (choice.finish_reason !== finish || Object.keys(choice.delta ?? {}).length) {
        throw incomplete('The model continued producing choices after completion.');
      }
      return;
    }
    if (choice.finish_reason != null) {
      finish = choice.finish_reason;
      if (finish !== 'stop' && !(requireModel && finish === 'length')) {
        throw incomplete(finish === 'length' ? 'The model reached its response limit.' : 'The model did not finish its answer.');
      }
    }
    if (choice.delta?.tool_calls || choice.delta?.function_call) throw incomplete('The model attempted an unsupported action.');
    const text = choice.delta?.content;
    if (typeof text === 'string' && text.length) {
      if (requireModel && !modelSeen) throw incomplete('The service did not identify the pinned model.');
      output += text;
      if (output.length > 32_000) throw incomplete('The model response was too large.');
      onText(text);
    }
  }
  try {
    while (!ended) {
      signal.throwIfAborted();
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > byteLimit) throw incomplete('The model stream was too large.');
      buffer += decoder.decode(value, { stream: true });
      let end;
      while (!ended && (end = buffer.indexOf('\n')) !== -1) {
        const line = buffer.slice(0, end).replace(/\r$/, '');
        buffer = buffer.slice(end + 1);
        if (!line) dispatch();
        else if (line.startsWith('data:')) frame.push(line.slice(5).replace(/^ /, ''));
      }
    }
    if (!ended || !finish) throw incomplete('The model connection ended before the answer finished.');
    if (requireModel && !modelSeen) throw incomplete('The service did not identify the pinned model.');
    onUsage?.(usage);
    if (finish === 'length') throw new GatewayError('completion_limit', 'The model reached its response limit.', { recoverable: true });
    if (!output.trim()) throw incomplete('The model connection ended before the answer finished.');
    return output;
  } finally { await reader.cancel().catch(() => {}); }
}

export function createInference(providers, { now = Date.now, deadlineMs = 44_000, attemptMs = 20_000 } = {}) {
  const health = new Map(providers.map(({ name }) => [name, { failures: 0, until: 0, probing: false }]));
  return async ({ messages, maxTokens, signal, structured = false, schema, onText = () => {}, meter }) => {
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(deadlineMs)]);
    let last, published = false, retryAt = Infinity;
    for (const provider of providers.slice(0, 2)) {
      const state = health.get(provider.name);
      if (state.until > now()) {
        retryAt = Math.min(retryAt, state.until);
        continue;
      }
      if (state.probing || deadline.aborted) continue;
      state.probing = state.until !== 0;
      try {
        const timeLimit = structured ? Math.min(deadlineMs, attemptMs + 16_000) : attemptMs;
        const attempt = AbortSignal.any([deadline, AbortSignal.timeout(timeLimit)]);
        const completionBudget = provider.completionBudget?.(maxTokens, structured) ?? maxTokens;
        let reservation, neurons = null;
        if (provider.meter) {
          if (!meter) throw new GatewayError('quota_unavailable', 'Online study capacity could not be checked.', { status:503, recoverable:true });
          reservation = await meter.reserve(provider.meter.reserveNeurons(messages,completionBudget,schema));
        }
        let text;
        try {
          attempt.throwIfAborted();
          const response = await provider.request(messages, completionBudget, attempt, structured, schema);
          text = await readCompletion(response, chunk => { published = true; onText(chunk); }, attempt, provider.model,
            usage => { if (provider.meter) neurons = provider.meter.usageNeurons(usage); }, !!provider.meter,
            provider.meter ? Math.min(2_500_000, 24_000 + completionBudget*768) : CEILING);
        } finally {
          if (reservation && neurons !== null) await meter.reconcile(reservation,neurons).catch(()=>{});
        }
        Object.assign(state, { failures: 0, until: 0 });
        return { text, provider: provider.name, model: provider.model };
      } catch (error) {
        if (signal.aborted) throw new GatewayError('cancelled', 'The request was stopped.', { recoverable: true });
        last = error instanceof GatewayError ? error : upstream('provider_unavailable', 'The model connection failed or timed out.');
        if (last.failover || last.code === 'incomplete') {
          state.failures++;
          if (state.failures >= 3 || last.status === 429) {
            state.until = now() + Math.max(30, last.retryAfterSeconds ?? 0) * 1000;
          }
        }
        if (published || !last.failover || deadline.aborted) throw last;
      } finally { state.probing = false; }
    }
    if (signal.aborted) throw new GatewayError('cancelled', 'The request was stopped.', { recoverable: true });
    if (!last && Number.isFinite(retryAt)) {
      throw new GatewayError('provider_cooldown', 'Online study is temporarily busy. You can continue with your downloaded lessons.',
        { status: 503, recoverable: true, retryAfterSeconds: Math.ceil((retryAt - now()) / 1000) });
    }
    throw last || new GatewayError('inference_unavailable', 'No configured model is currently available.', { status: 503, recoverable: true });
  };
}
