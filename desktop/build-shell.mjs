import { copyFile } from 'node:fs/promises';
import { build } from 'esbuild';

const project = new URL('../', import.meta.url);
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
  }),
  ...fonts.map(([from, to]) => copyFile(new URL(from, project), new URL(to, project))),
]);
