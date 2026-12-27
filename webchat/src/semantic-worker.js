import { Tokenizer } from '@huggingface/tokenizers';
import { env, InferenceSession, Tensor } from 'onnxruntime-web/wasm';

const assets = new URL('./semantic/', import.meta.url);
env.wasm.numThreads = 1;
env.wasm.wasmPaths = assets.href;

async function read(name, method) {
  const response = await fetch(new URL(name, assets), { redirect: 'error' });
  if (!response.ok) throw new Error('Local model unavailable');
  return response[method]();
}

async function load() {
  const [tokenizer, config, model] = await Promise.all([
    read('tokenizer.json', 'json'),
    read('tokenizer_config.json', 'json'),
    read('model_quantized.onnx', 'arrayBuffer'),
  ]);
  return {
    tokenizer: new Tokenizer(tokenizer, config),
    session: await InferenceSession.create(model, { executionProviders: ['wasm'] }),
  };
}

let engine;
async function embed(texts) {
  const { tokenizer, session } = await (engine ??= load());
  const vectors = [];
  for (let offset = 0; offset < texts.length; offset += 8) {
    const batch = texts.slice(offset, offset + 8).map(text =>
      tokenizer.encode(text, { add_special_tokens: true, truncation: true, max_length: 128 }).ids);
    const width = Math.max(...batch.map(ids => ids.length));
    const ids = new BigInt64Array(batch.length * width);
    const mask = new BigInt64Array(ids.length);
    for (let i = 0; i < batch.length; i++) {
      ids.set(batch[i].map(BigInt), i * width);
      mask.fill(1n, i * width, i * width + batch[i].length);
    }
    const shape = [batch.length, width];
    const feeds = { input_ids: new Tensor('int64', ids, shape), attention_mask: new Tensor('int64', mask, shape) };
    if (session.inputNames.includes('token_type_ids')) {
      feeds.token_type_ids = new Tensor('int64', new BigInt64Array(ids.length), shape);
    }
    const output = (await session.run(feeds))[session.outputNames[0]];
    const dimension = output.dims.at(-1);
    for (let i = 0; i < batch.length; i++) {
      const pooled = new Float32Array(dimension);
      for (let token = 0; token < batch[i].length; token++) {
        const start = (i * width + token) * dimension;
        for (let j = 0; j < dimension; j++) pooled[j] += output.data[start + j];
      }
      const norm = Math.hypot(...pooled) || 1;
      vectors.push(pooled.map(value => value / norm));
    }
  }
  return vectors;
}

let queue = Promise.resolve();
self.onmessage = ({ data }) => {
  queue = queue.then(async () => {
    const { id, texts } = data;
    try {
      if (!Array.isArray(texts) || texts.length < 1 || texts.length > 160 ||
          texts.some(text => typeof text !== 'string' || !text.trim() || text.length > 800)) throw new Error();
      const vectors = await embed(texts);
      self.postMessage({ id, vectors }, vectors.map(vector => vector.buffer));
    } catch {
      self.postMessage({ id, vectors: null });
    }
  });
};
