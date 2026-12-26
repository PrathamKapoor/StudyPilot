export const guestStorageKey = 'studypilot-guest-deadline';
const duration = 2 * 60 * 60 * 1000;

export function guestSession(storage, now = Date.now()) {
  const stored = storage.getItem(guestStorageKey);
  if (stored === null) return { status: 'available' };
  const expiresAt = Number(stored);
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= now || expiresAt > now + duration) {
    return { status: 'expired' };
  }
  return { status: 'active', expiresAt };
}

export function startGuest(storage, now = Date.now()) {
  const session = guestSession(storage, now);
  if (session.status !== 'available') return session;
  const expiresAt = now + duration;
  storage.setItem(guestStorageKey, expiresAt);
  return { status: 'active', expiresAt };
}

export function endGuest(storage) {
  if (storage.getItem(guestStorageKey) !== null) storage.setItem(guestStorageKey, '0');
}
