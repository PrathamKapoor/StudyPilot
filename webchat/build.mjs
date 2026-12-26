import {build} from 'esbuild';
import {mkdir,copyFile,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {buildLanding} from './build-landing.mjs';
await mkdir('public/dist',{recursive:true});
await mkdir('public/assets',{recursive:true});
for (const file of ['style.css','chat.css','course.css','workspace.css','auth.css','auth.html']) await copyFile(file,'public/'+file);
const study=await readFile('study.html','utf8');
const course=await readFile('course.html','utf8');
const fragment=name=>study.split(`<!-- BEGIN ${name} -->`)[1].split(`<!-- END ${name} -->`)[0];
const withAccount=html=>html.replace('</head>','<script type="module" src="/dist/workspace-account.js"></script></head>');
await Promise.all([
  writeFile('public/study.html',withAccount(study)),
  writeFile('public/course.html',withAccount(course).replace('<!-- SHARED CHAT -->',fragment('SHARED CHAT')).replace('<!-- CHAT DIALOGS -->',fragment('CHAT DIALOGS'))),
  buildLanding(resolve('public')),
  copyFile('node_modules/geist/dist/fonts/geist-mono/GeistMono-Variable.woff2','public/assets/geist-mono.woff2'),
  copyFile('node_modules/geist/LICENSE.txt','public/assets/geist-license.txt'),
  copyFile('src/react-bits/LICENSE.md','public/assets/react-bits-license.md'),
]);
await build({entryPoints:['src/chat.js'],bundle:true,jsx:'automatic',format:'esm',outfile:'public/dist/chat.js',minify:true,target:'chrome120'});
await build({entryPoints:['src/course.js'],bundle:true,format:'esm',outfile:'public/dist/course.js',minify:true,target:'chrome120'});
await build({entryPoints:['src/entry.js','src/web-auth-ui.js','src/workspace-account.js'],bundle:true,format:'esm',outdir:'public/dist',minify:true,target:'chrome120'});
await copyFile('node_modules/pdfjs-dist/build/pdf.worker.min.mjs','public/dist/pdf.worker.min.mjs');
