import test from 'node:test';
import assert from 'node:assert/strict';
import {getSemanticStatus,localEmbeddings,resetSemanticWorker} from '../src/semantic-client.js';

test('semantic initialization failure settles pending work and the next request can restart', async () => {
  const workers = [];
  globalThis.__STUDYPILOT_EMBEDDINGS__ = true;
  globalThis.Worker = class {
    constructor() { workers.push(this); }
    postMessage(message) { this.request = message; }
    terminate() { this.terminated = true; }
    reply(vectors) { this.onmessage({data:{id:this.request.id,vectors}}); }
  };
  try {
    assert.equal(await localEmbeddings(['']), null);
    assert.equal(workers.length, 0);
    const attempt = localEmbeddings(['valid academic topic']);
    assert.equal(getSemanticStatus(), 'loading');
    workers[0].reply(null);
    assert.equal(await attempt, null);
    assert.equal(getSemanticStatus(), 'failed');
    assert.equal(workers[0].terminated, true);
    const retry = localEmbeddings(['valid academic topic']);
    const vectors = [new Float32Array([1,0])];
    workers[0].reply(vectors);
    assert.equal(getSemanticStatus(), 'loading');
    workers[1].reply(vectors);
    assert.deepEqual(await retry, vectors);
    assert.equal(getSemanticStatus(), 'ready');
    const malformed = localEmbeddings(['first topic', 'second topic']);
    workers[1].reply(vectors);
    assert.equal(await malformed, null);
    assert.equal(getSemanticStatus(), 'failed');
    assert.equal(await localEmbeddings(['a stalled request'], {timeoutMs:1}), null);
    assert.equal(getSemanticStatus(), 'timeout');
    assert.equal(workers[1].terminated, true);
  } finally {
    resetSemanticWorker();
    delete globalThis.Worker;
    delete globalThis.__STUDYPILOT_EMBEDDINGS__;
  }
});
