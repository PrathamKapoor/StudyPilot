import { copyFile, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { transform } from 'esbuild';
import asar from '@electron/asar';

const root = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
const pkg = require('../package.json');
const builderStage = join(root, 'desktop/.release-app');

const nodeScripts = [
  'academic', 'adaptive', 'calendar', 'catalog', 'conversation', 'curriculum-approval',
  'gateway-client', 'google-handoff', 'hosted-session', 'learning', 'main', 'preload',
  'online-services', 'privacy', 'profiles', 'student', 'student-preload', 'workspace',
].map(name => `desktop/${name}.cjs`).concat('hosted/allocate.cjs', 'webchat/server/desktop-release.cjs');

const sharedModules = [
  'assessment', 'curriculum', 'facts', 'intent-language', 'intent-ngrams', 'lesson-packs', 'planning', 'retrieval', 'semester', 'study-intent', 'timetable',
].map(name => `webchat/src/${name}.js`);

const browserScripts = ['desktop/renderer.js', 'desktop/student-ui.js', 'web/app.js'];

const assets = [
  'desktop/catalog.json',
  'desktop/production-services.json',
  'desktop/index.html', 'desktop/student.html', 'desktop/style.css', 'desktop/student.css',
  'desktop/student-theme.css', 'desktop/student-shell.bundle.css',
  'desktop/mascot.bundle.js', 'desktop/dialogue.bundle.js', 'desktop/student-shell.bundle.js',
  'desktop/studypilot.png', 'desktop/studypilot.svg',
  'desktop/geist-sans.woff2', 'desktop/geist-mono.woff2', 'desktop/geist-license.txt',
  ...[
    'index.html', 'landing.css', 'public-landing.css', 'dist/landing.css', 'dist/landing.js',
    'assets/geist-sans.woff2', 'assets/geist-mono.woff2', 'assets/geist-license.txt',
    'assets/fonts/archivo-latin-500-normal.woff2', 'assets/fonts/archivo-latin-600-normal.woff2',
    'assets/fonts/archivo-latin-700-normal.woff2', 'assets/fonts/archivo-license.txt',
    'assets/pip-icon.png', 'assets/studypilot.svg', 'assets/demo-poster.jpg',
    'assets/studypilot-demo.mp4',
  ].map(name => `desktop/intro/${name}`),
  'web/index.html', 'web/style.css', 'web/Inter.woff2', 'web/inter-OFL.txt',
];

const pythonModules = [
  'agents.py', 'carry.py', 'desktop_agent.py', 'guide.py',
  'practice.py', 'privacy.py', 'server.py', 'sources.py', 'studyfiles.py',
];

const licenseFiles = {
  'react-bits.md': 'webchat/src/react-bits/LICENSE.md',
  'react.txt': 'node_modules/react/LICENSE',
  'react-dom.txt': 'node_modules/react-dom/LICENSE',
  'scheduler.txt': 'node_modules/scheduler/LICENSE',
  'lucide-react.txt': 'node_modules/lucide-react/LICENSE',
  'katex.txt': 'node_modules/katex/LICENSE',
  'three.txt': 'node_modules/three/LICENSE',
  'esbuild.md': 'node_modules/esbuild/LICENSE.md',
  'hugeicons-core-free.md': 'node_modules/@hugeicons/core-free-icons/LICENSE.md',
  'hugeicons-react.md': 'node_modules/@hugeicons/react/LICENSE.md',
  ...Object.fromEntries(['motion', 'framer-motion', 'motion-dom', 'motion-utils'].map(name => [
    `${name}.md`, `webchat/node_modules/${name}/LICENSE.md`,
  ])),
};

const targetPath = source => /^(web\/|[^/]+\.py$)/.test(source) ? `local-service/${source}` : source;
const secretPatterns = [
  ['private-key', /-----BEGIN (?:(?:OPENSSH|RSA|EC|DSA|ENCRYPTED) )?PRIVATE KEY-----\s+[A-Za-z0-9+/]{24}/],
  ['authenticated-database-url', /postgres(?:ql)?:\/\/[^\s/'":]+:[^\s/'"@]+@[^\s/'"]+/i],
  ['github-token', /\b(?:gh[pousr]_[a-zA-Z0-9]{36}|github_pat_[a-zA-Z0-9_]{60,})\b/],
  ['aws-access-key', /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/],
  ['openai-api-key', /\bsk-(?:proj-|svcacct-)[a-zA-Z0-9_-]{28,}\b/],
];

async function outputPath(destination, name) {
  const output = join(destination, name);
  await mkdir(dirname(output), { recursive: true });
  return output;
}

async function copy(destination, source, target = targetPath(source)) {
  await copyFile(join(root, source), await outputPath(destination, target));
}

async function minify(destination, source, platform, format) {
  const { code } = await transform(await readFile(join(root, source), 'utf8'), {
    sourcefile: source, platform, format, minify: true, legalComments: 'inline',
    target: platform === 'browser' ? 'chrome120' : 'node24',
  });
  await writeFile(await outputPath(destination, targetPath(source)), code);
}

async function stage(destination, metadata) {
  const version = {
    name: pkg.name, version: pkg.version, description: pkg.description, main: pkg.main, private: true,
  };
  await mkdir(destination, { recursive: true });
  await Promise.all([
    writeFile(join(destination, 'package.json'), JSON.stringify(version) + '\n'),
    outputPath(destination, 'webchat/package.json').then(file => writeFile(file, '{"type":"module"}\n')),
    ...assets.map(source => copy(destination, source)),
    ...pythonModules.map(source => copy(destination, source)),
    ...nodeScripts.map(source => minify(destination, source, 'node', 'cjs')),
    ...sharedModules.map(source => minify(destination, source, 'node', 'esm')),
    ...browserScripts.map(source => minify(destination, source, 'browser')),
    ...Object.entries(licenseFiles).map(([name, source]) => copy(destination, source, `licenses/${name}`)),
  ]);
  if (metadata) {
    await writeFile(join(destination, 'desktop/build-info.json'), JSON.stringify(metadata) + '\n');
  }
}

function inspect(archive) {
  const names = asar.listPackage(archive).map(entry => entry.slice(1));
  const expected = new Set([
    'package.json', 'desktop/build-info.json', 'webchat/package.json',
    ...[...assets, ...pythonModules, ...nodeScripts, ...sharedModules, ...browserScripts].map(targetPath),
    ...Object.keys(licenseFiles).map(name => `licenses/${name}`),
  ]);
  const unpacked = [];
  const entries = [];
  for (const entry of names) {
    const member = asar.statFile(archive, entry);
    if ('files' in member) continue;
    const path = entry.split(sep).join('/');
    const source = path.endsWith('.pyc') ? path.slice(0, -1) : path;
    if (!expected.delete(source)) throw new Error(`Unexpected ASAR member: ${path}`);
    if (Boolean(member.unpacked) !== path.startsWith('local-service/')) {
      throw new Error(`Incorrect ASAR placement: ${path}`);
    }
    const content = asar.extractFile(archive, entry).toString('latin1');
    for (const [label, pattern] of secretPatterns) {
      if (pattern.test(content)) {
        throw new Error(`Potential ${label} in ${path}`);
      }
    }
    if (member.unpacked) unpacked.push(path);
    entries.push({ path, bytes: member.size, sha256: member.integrity.hash, unpacked: Boolean(member.unpacked) });
  }
  if (expected.size) throw new Error(`Missing ASAR members: ${[...expected].join(', ')}`);
  return { entries, unpacked };
}

const [command, first, second] = process.argv.slice(2);
if (command === 'stage') {
  await stage(resolve(first), JSON.parse(await readFile(second, 'utf8')));
} else if (command === 'archive') {
  await asar.createPackageWithOptions(resolve(first), resolve(second), { unpackDir: 'local-service' });
  console.log(JSON.stringify(inspect(resolve(second))));
} else if (command === undefined) {
  const temp = await mkdtemp(join(root, 'desktop/.release-app-'));
  try {
    await stage(temp);
    await rm(builderStage, { recursive: true, force: true });
    await rename(temp, builderStage);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
} else {
  throw new Error('Unknown desktop staging command');
}
