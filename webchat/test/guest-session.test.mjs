import assert from 'node:assert/strict';
import test from 'node:test';
import { endGuest, guestSession, guestStorageKey, startGuest } from '../src/guest-session.js';

function browserStorage() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
  };
}

test('guest access has an absolute two-hour deadline shared across browser tabs', () => {
  const storage = browserStorage(), now = 1800000000000;
  const end = now + 2 * 60 * 60 * 1000;
  assert.deepEqual(guestSession(storage, now), { status: 'available' });
  assert.deepEqual(startGuest(storage, now), { status: 'active', expiresAt: end });
  assert.deepEqual(startGuest(storage, end - 1), { status: 'active', expiresAt: end });
  assert.deepEqual(guestSession(storage, end), { status: 'expired' });
  assert.deepEqual(startGuest(storage, end + 1000), { status: 'expired' });
});

test('account upgrade consumes the guest trial and preserves local coursework', () => {
  const storage = browserStorage(), now = 1800000000000;
  storage.setItem('local-course', 'student progress');
  endGuest(storage);
  assert.equal(guestSession(storage, now).status, 'available');
  startGuest(storage, now);
  endGuest(storage);
  assert.equal(guestSession(storage, now).status, 'expired');
  assert.equal(storage.getItem('local-course'), 'student progress');
});

test('invalid or excessively distant deadlines cannot grant guest access', () => {
  const storage = browserStorage(), now = 1800000000000;
  for (const deadline of ['invalid', Infinity, now + 86400000]) {
    storage.setItem(guestStorageKey, deadline);
    assert.equal(guestSession(storage, now).status, 'expired');
  }
});
