import { intentExamples } from './intent-language.js';

let worker, prototypes, sequence = 0;
const pending = new Map();

function stop() {
  worker?.terminate();
  worker = undefined;
  prototypes = undefined;
  for (const complete of pending.values()) complete(null);
}

export function localEmbeddings(texts) {
  if (typeof __STUDYPILOT_EMBEDDINGS__ === 'undefined' || !__STUDYPILOT_EMBEDDINGS__ ||
      typeof Worker !== 'function') return Promise.resolve(null);
  try {
    if (!worker) {
      worker = new Worker('/dist/semantic-worker.js', { type: 'module' });
      worker.onmessage = ({ data }) => pending.get(data.id)?.(data.vectors);
      worker.onerror = stop;
    }
    return new Promise(resolve => {
      const id = ++sequence;
      const timeout = setTimeout(stop, 45000);
      pending.set(id, vectors => {
        clearTimeout(timeout);
        pending.delete(id);
        resolve(vectors);
      });
      try { worker.postMessage({ id, texts }); } catch { stop(); }
    });
  } catch {
    stop();
    return Promise.resolve(null);
  }
}

export const dotProduct = (a, b) => a.reduce((sum, value, index) => sum + value * b[index], 0);

async function intentPrototypes() {
  const examples = Object.entries(intentExamples);
  const values = await localEmbeddings(examples.flatMap(([, texts]) => texts));
  if (!values) return null;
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

export async function classifySemanticIntent(input) {
  if (!input || input.length > 800) return null;
  const model = await (prototypes ??= intentPrototypes());
  if (!model) {
    prototypes = undefined;
    return null;
  }
  const vectors = await localEmbeddings([input]);
  if (!vectors) return null;
  const ranked = model.map(([type, vector]) => ({ type, score: dotProduct(vectors[0], vector) }))
    .sort((a, b) => b.score - a.score);
  const [best, next] = ranked;
  const margin = best.score - next.score;
  return best.score >= .35 && margin >= .06 ? { ...best, margin } : null;
}
