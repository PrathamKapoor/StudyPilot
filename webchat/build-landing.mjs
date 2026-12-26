import {build} from 'esbuild';
import {copyFile,mkdir,readFile,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const require=createRequire(import.meta.url);
const sansFont=require.resolve('geist/fonts/geist-sans/Geist-Variable.woff2');
const monoFont=require.resolve('geist/fonts/geist-mono/GeistMono-Variable.woff2');
const source=fileURLToPath(new URL('./',import.meta.url));
const geistLicense=join(source,'node_modules/geist/LICENSE.txt');

export async function buildLanding(destination,{native=false}={}){
  await Promise.all(['assets/fonts','dist'].map(name=>mkdir(join(destination,name),{recursive:true})));
  const markup=await readFile(join(source,'index.html'),'utf8');
  const landing=native?markup.replace('<script src="/assets/theme.js"></script>','').replace('data-platform="web"','data-platform="native"')
    .replace('<script defer src="/assets/favicon-animation.js"></script>','')
    .replace('<title>StudyPilot — Make progress, not just notes</title>','<title>StudyPilot</title>')
    .replace('<script type="module" src="/dist/landing.js">','<script defer src="/dist/landing.js">')
    .replaceAll(/href="\/(?:auth\.html|start\.html(?:#desktop-profile)?|course\.html(?:\?[^"]*)?|study\.html)"/g,'href="/desktop/student.html"'):markup;
  const copies=[
    ['landing.css','landing.css'],
    ['public-landing.css','public-landing.css'],
    ...['demo-poster.jpg','studypilot-demo.mp4','studypilot.svg','pip-icon.png'].map(asset=>[`assets/${asset}`,`assets/${asset}`]),
    ...['archivo-latin-500-normal.woff2','archivo-latin-600-normal.woff2','archivo-latin-700-normal.woff2','archivo-license.txt'].map(font=>[`assets/fonts/${font}`,`assets/fonts/${font}`]),
  ];
  await Promise.all([
    ...copies.map(([input,output])=>copyFile(join(source,input),join(destination,output))),
    copyFile(sansFont,join(destination,'assets/geist-sans.woff2')),
    copyFile(monoFont,join(destination,'assets/geist-mono.woff2')),
    copyFile(geistLicense,join(destination,'assets/geist-license.txt')),
    copyFile(join(source,'src/react-bits/LICENSE.md'),join(destination,'assets/react-bits-license.md')),
    ...(native?[]:[copyFile(join(source,'src/theme.js'),join(destination,'assets/theme.js')),copyFile(join(source,'src/favicon.js'),join(destination,'assets/favicon-animation.js'))]),
    writeFile(join(destination,'index.html'),landing),
    build({absWorkingDir:source,entryPoints:['src/landing.jsx'],bundle:true,jsx:'automatic',format:native?'iife':'esm',minify:true,target:'chrome120',outfile:join(destination,'dist/landing.js')}),
    ...(native?[]:[writeFile(join(destination,'about.html'),landing),copyFile(join(source,'start.html'),join(destination,'start.html'))]),
  ]);
}
