import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const workspace = await readFile(new URL('../src/workspace.tsx', import.meta.url), 'utf8');
const styles = await readFile(new URL('../workspace.css', import.meta.url), 'utf8');

test('hosted planner keeps atomic announcements for generation and handoff states', () => {
  assert.match(workspace, /aria-live="polite"[^>]*aria-atomic="true"/);
  assert.match(workspace, /Requesting online outline/);
  assert.match(workspace, /Planning preferences changed/);
  assert.match(workspace, /Generation stopped/);
  assert.match(workspace, /Opening approved course/);
  assert.match(workspace, /role="alert"[^>]*aria-atomic="true"/);
});

test('hosted planner controls show a high contrast keyboard focus indicator', () => {
  assert.match(styles, /\.web-planner\s+:is\([^}]*:focus-visible/);
});
