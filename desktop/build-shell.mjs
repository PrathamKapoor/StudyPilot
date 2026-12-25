import { copyFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { build } from 'esbuild';
import { buildLanding } from '../webchat/build-landing.mjs';

const project = new URL('../', import.meta.url);
const require = createRequire(import.meta.url);
const fonts = [
  ['node_modules/geist/dist/fonts/geist-sans/Geist-Variable.woff2', 'desktop/geist-sans.woff2'],
  ['node_modules/geist/dist/fonts/geist-mono/GeistMono-Variable.woff2', 'desktop/geist-mono.woff2'],
  ['node_modules/geist/LICENSE.txt', 'desktop/geist-license.txt'],
];

await Promise.all([
  build({
    entryPoints: ['desktop/student-shell.tsx'],
    outfile: 'desktop/student-shell.bundle.js',
    bundle: true,
    format: 'iife',
    jsx: 'automatic',
    minify: true,
    platform: 'browser',
    target: 'chrome120',
    alias: Object.fromEntries(['react', 'react-dom'].map(name => [name, dirname(require.resolve(`${name}/package.json`))])),
  }),
  ...fonts.map(([from, to]) => copyFile(new URL(from, project), new URL(to, project))),
  buildLanding(resolve('desktop/intro'), { native: true }),
]);
