import {createHash} from 'node:crypto';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

export const semanticAssets = {
  'tokenizer.json': 'da0e79933b9ed51798a3ae27893d3c5fa4a201126cef75586296df9b4d2c62a0',
  'tokenizer_config.json': '9261e7d79b44c8195c1cada2b453e55b00aeb81e907a6664974b4d7776172ab3',
  'model_quantized.onnx': 'afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1',
};
const model = 'https://huggingface.co/Xenova/all-MiniLM-L6-v2/resolve/751bff37182d3f1213fa05d7196b954e230abad9/';
const sourcePaths = { 'model_quantized.onnx': 'onnx/model_quantized.onnx' };

export function checkSemanticAsset(name, bytes) {
  if (createHash('sha256').update(bytes).digest('hex') !== semanticAssets[name]) {
    throw new Error('Unexpected model asset ' + name);
  }
}

async function prepareAssets() {
  const directory = fileURLToPath(new URL('./semantic-assets/', import.meta.url));
  await mkdir(directory, {recursive:true});
  for (const name of Object.keys(semanticAssets)) {
    const path = join(directory, name);
    const existing = await readFile(path).catch(error => {
      if (error.code !== 'ENOENT') throw error;
      return null;
    });
    if (existing) {
      checkSemanticAsset(name, existing);
      continue;
    }
    const response = await fetch(new URL(sourcePaths[name] ?? name, model), {signal:AbortSignal.timeout(180000)});
    if (!response.ok) throw new Error('Could not download public model asset ' + name);
    const bytes = Buffer.from(await response.arrayBuffer());
    checkSemanticAsset(name, bytes);
    await writeFile(path, bytes, {flag:'wx'});
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await prepareAssets();
