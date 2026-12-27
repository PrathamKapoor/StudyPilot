import {checkSemanticAsset, semanticAssets} from './prepare-semantic-assets.mjs';
import {build} from 'esbuild';
import {mkdir,copyFile,readFile,writeFile,stat} from 'node:fs/promises';
import {resolve} from 'node:path';
import {buildLanding} from './build-landing.mjs';
await mkdir('public/dist',{recursive:true});
await mkdir('public/assets',{recursive:true});
for (const file of ['style.css','chat.css','course.css','workspace.css','auth.css','auth.html']) await copyFile(file,'public/'+file);
const study=await readFile('study.html','utf8');
const course=await readFile('course.html','utf8');
const fragment=name=>study.split(`<!-- BEGIN ${name} -->`)[1].split(`<!-- END ${name} -->`)[0];
const withAccount=html=>html.replace('<head>','<head><script type="module" src="/dist/workspace-account.js"></script>');
await Promise.all([
  writeFile('public/study.html',withAccount(study)),
  writeFile('public/course.html',withAccount(course).replace('<!-- SHARED CHAT -->',fragment('SHARED CHAT')).replace('<!-- CHAT DIALOGS -->',fragment('CHAT DIALOGS'))),
  buildLanding(resolve('public')),
  copyFile('node_modules/geist/dist/fonts/geist-mono/GeistMono-Variable.woff2','public/assets/geist-mono.woff2'),
  copyFile('node_modules/geist/LICENSE.txt','public/assets/geist-license.txt'),
  copyFile('src/react-bits/LICENSE.md','public/assets/react-bits-license.md'),
]);
const semantic = process.env.STUDYPILOT_LOCAL_EMBEDDINGS !== '0' && await stat('semantic-assets').then(info => info.isDirectory(), error => {
  if (error.code === 'ENOENT') return false;
  throw error;
});
const semanticDefine = {__STUDYPILOT_EMBEDDINGS__: JSON.stringify(semantic)};
if (semantic) {
  const destination = 'public/dist/semantic';
  await mkdir(destination, {recursive: true});
  for (const name of Object.keys(semanticAssets)) {
    const bytes = await readFile('semantic-assets/' + name);
    checkSemanticAsset(name, bytes);
    await writeFile(destination + '/' + name, bytes);
  }
  for (const extension of ['mjs','wasm']) {
    const name = 'ort-wasm-simd-threaded.' + extension;
    await copyFile('node_modules/onnxruntime-web/dist/' + name, destination + '/' + name);
  }
  await build({entryPoints:['src/semantic-worker.js'],bundle:true,format:'esm',outfile:'public/dist/semantic-worker.js',minify:true,target:'chrome120'});
}
await build({entryPoints:['src/chat.js'],define:semanticDefine,bundle:true,jsx:'automatic',format:'esm',outfile:'public/dist/chat.js',minify:true,target:'chrome120'});
await build({entryPoints:['src/course.js'],define:semanticDefine,bundle:true,format:'esm',outfile:'public/dist/course.js',minify:true,target:'chrome120'});
await build({entryPoints:['src/entry.js','src/web-auth-ui.js','src/workspace-account.js'],bundle:true,format:'esm',outdir:'public/dist',minify:true,target:'chrome120'});
await copyFile('node_modules/pdfjs-dist/build/pdf.worker.min.mjs','public/dist/pdf.worker.min.mjs');
