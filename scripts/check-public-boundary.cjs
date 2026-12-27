'use strict';

const { execFileSync } = require('node:child_process');
const path = require('node:path');

const root = path.join(__dirname, '..');
const privateDirectories = new Set(['private', 'private-research', 'owner-delivery', 'held-out-private']);
const trackedFiles = execFileSync('git', ['ls-files', '-z'], { cwd: root, maxBuffer: 16 * 1024 * 1024 })
  .toString('utf8').split('\0').filter(Boolean);
const forbidden = trackedFiles.filter(file => {
  const parts = file.toLowerCase().split('/');
  const name = parts.at(-1);
  return parts.some(part => privateDirectories.has(part)) || name === 'proprietary-audit.md';
});

if (forbidden.length > 0) {
  console.error('Public checkout contains ' + forbidden.length + ' tracked private path(s). Review the index before publication.');
  process.exitCode = 1;
} else {
  console.log('Public checkout passed the private-path check.');
}
