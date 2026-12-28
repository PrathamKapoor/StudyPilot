import { intentExamples } from './intent-language.js';

let worker, prototypes, sequence = 0, epoch = 0;
let status = 'idle';
const listeners = new Set();
const pending = new Map();

function setStatus(next) {
  if (status === next) return;
  status = next;
  for (const listener of listeners) {
    try { listener(status); } catch {}
  }
}

export function getSemanticStatus() {
  return status;
}

export function onSemanticStatus(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function stop(nextStatus = 'failed') {
  epoch++;
  worker?.terminate();
  worker = undefined;
  prototypes = undefined;
  for (const { complete } of [...pending.values()]) complete(null);
  pending.clear();
  setStatus(nextStatus);
}

export function resetSemanticWorker() {
  stop('idle');
}

function validVectors(vectors, count) {
  if (!Array.isArray(vectors) || vectors.length !== count) return false;
  const dimension = vectors[0]?.length;
  return Number.isInteger(dimension) && dimension > 0 && vectors.every(vector =>
    vector instanceof Float32Array && vector.length === dimension && vector.every(Number.isFinite));
}

export function localEmbeddings(texts, { timeoutMs = 20000 } = {}) {
  if (typeof __STUDYPILOT_EMBEDDINGS__ === 'undefined' || !__STUDYPILOT_EMBEDDINGS__ ||
      typeof Worker !== 'function') {
    setStatus('unavailable');
    return Promise.resolve(null);
  }
  if (!Array.isArray(texts) || !texts.length || texts.length > 160 ||
      texts.some(text => typeof text !== 'string' || !text.trim() || text.length > 800)) {
    return Promise.resolve(null);
  }
  try {
    if (!worker) {
      setStatus('loading');
      const currentEpoch = epoch;
      worker = new Worker('/dist/semantic-worker.js', { type: 'module' });
      worker.onmessage = ({ data }) => {
        if (currentEpoch !== epoch) return;
        const request = pending.get(data?.id);
        if (!request) return;
        if (!validVectors(data.vectors, request.count)) {
          stop('failed');
          return;
        }
        setStatus('ready');
        request.complete(data.vectors);
      };
      worker.onerror = worker.onmessageerror = () => {
        if (currentEpoch !== epoch) return;
        stop('failed');
      };
    }
    return new Promise(resolve => {
      const id = ++sequence;
      const currentEpoch = epoch;
      const timeout = setTimeout(() => {
        if (currentEpoch !== epoch) return;
        pending.get(id)?.complete(null);
        if (pending.size === 0) stop('timeout');
      }, timeoutMs);
      pending.set(id, {
        count: texts.length,
        complete(vectors) {
          clearTimeout(timeout);
          pending.delete(id);
          resolve(vectors);
        },
      });
      try { worker.postMessage({ id, texts }); } catch { stop('failed'); }
    });
  } catch {
    stop('failed');
    return Promise.resolve(null);
  }
}

export const dotProduct = (a, b) => a.reduce((sum, value, index) => sum + value * b[index], 0);

export const semanticIntentExamples = Object.values(intentExamples).flat();

export function makeSemanticIntentModel(values) {
  const examples = Object.entries(intentExamples);
  let offset = 0;
  return examples.map(([type, texts]) => {
    const centroid = new Float32Array(values[0].length);
    for (let i = 0; i < texts.length; i++, offset++) {
      values[offset].forEach((value, index) => { centroid[index] += value; });
    }
    const norm = Math.hypot(...centroid) || 1;
    return [type, centroid.map(value => value / norm)];
  });
}

export function scoreSemanticIntent(inputVector, model) {
  const ranked = model.map(([type, vector]) => ({ type, score: dotProduct(inputVector, vector) }))
    .sort((a, b) => b.score - a.score);
  const [best, next] = ranked;
  const margin = best.score - next.score;
  return best.score >= .35 && margin >= .06 ? { ...best, margin } : null;
}

export async function classifySemanticIntent(input) {
  if (!input?.trim() || input.length > 800) return null;
  const currentEpoch = epoch;
  const pendingModel = prototypes ??= localEmbeddings(semanticIntentExamples)
    .then(values => values ? makeSemanticIntentModel(values) : null);
  const model = await pendingModel;
  if (!model) {
    if (prototypes === pendingModel) prototypes = undefined;
    return null;
  }
  if (epoch !== currentEpoch) return null;
  const vectors = await localEmbeddings([input]);
  return vectors && epoch === currentEpoch ? scoreSemanticIntent(vectors[0], model) : null;
}
