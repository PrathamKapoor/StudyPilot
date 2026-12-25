import {build} from 'esbuild';
import {mkdir,copyFile,readFile,writeFile} from 'node:fs/promises';
await mkdir('public/dist',{recursive:true});
await mkdir('public/assets',{recursive:true});
for(const file of ['demo-poster.jpg','studypilot-demo.mp4','studypilot.svg'])await copyFile('assets/'+file,'public/assets/'+file);
for (const file of ['landing.css','style.css','chat.css','course.css','workspace.css']) await copyFile(file,'public/'+file);
const study=await readFile('study.html','utf8');
const course=await readFile('course.html','utf8');
const fragment=name=>study.split(`<!-- BEGIN ${name} -->`)[1].split(`<!-- END ${name} -->`)[0];
await Promise.all([
  writeFile('public/index.html',study),
  writeFile('public/study.html',study),
  writeFile('public/course.html',course.replace('<!-- SHARED CHAT -->',fragment('SHARED CHAT')).replace('<!-- CHAT DIALOGS -->',fragment('CHAT DIALOGS'))),
  copyFile('index.html','public/about.html'),
  copyFile('node_modules/geist/dist/fonts/geist-sans/Geist-Variable.woff2','public/assets/geist-sans.woff2'),
  copyFile('node_modules/geist/dist/fonts/geist-mono/GeistMono-Variable.woff2','public/assets/geist-mono.woff2'),
  copyFile('node_modules/geist/LICENSE.txt','public/assets/geist-license.txt'),
  copyFile('src/react-bits/LICENSE.md','public/assets/react-bits-license.md'),
]);
await build({entryPoints:['src/chat.js'],bundle:true,jsx:'automatic',format:'esm',outfile:'public/dist/chat.js',minify:true,target:'chrome120'});
await build({entryPoints:['src/landing.js'],bundle:true,format:'esm',outfile:'public/dist/landing.js',minify:true,target:'chrome120'});
await build({entryPoints:['src/course.js'],bundle:true,format:'esm',outfile:'public/dist/course.js',minify:true,target:'chrome120'});
await copyFile('node_modules/pdfjs-dist/build/pdf.worker.min.mjs','public/dist/pdf.worker.min.mjs');
