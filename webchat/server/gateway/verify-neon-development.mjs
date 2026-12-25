import { randomBytes, randomUUID } from 'node:crypto';
import { decodeJwt } from 'jose';
import { createGateway } from './handler.js';
import { createQuota } from './access.js';

if (!process.argv.includes('--development-resource')) {
  console.error('Pass --development-resource only for an approved Neon development project. This probe can create a synthetic account.');
  process.exit(2);
}
const env = { ...process.env, STUDYPILOT_GATEWAY_MODE: 'production' };
const quota = createQuota(env), subject = 'gateway synthetic smoke ' + randomUUID(), reservation = randomUUID();
await quota.reserve(subject, reservation);
try {
  let denied = false;
  try { await quota.reserve(subject, randomUUID()); } catch (error) { denied = error.code === 'request_active'; }
  if (!denied) throw Error('Neon development quota did not enforce independent active requests.');
  console.log(JSON.stringify({ liveQuota: true, concurrencyDenied: true }));
} finally { await quota.release(subject, reservation); }

const base = new URL(env.NEON_AUTH_URL || env.STUDYPILOT_NEON_NEON_AUTH_BASE_URL);
if (base.protocol !== 'https:' || !base.hostname.endsWith('.neon.tech') || base.username || base.password) throw Error('Invalid development Auth URL.');
const auth = base.href.replace(/\/$/, '');
const origin = 'http://localhost:3000';
const response = await fetch(auth + '/sign-up/email', {
  method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15_000),
  headers: { 'Content-Type': 'application/json', Origin: origin },
  body: JSON.stringify({
    name: 'StudyPilot development smoke',
    email: 'studypilot-smoke-' + randomBytes(7).toString('hex') + '@example.com', password: randomBytes(24).toString('base64url'),
  }),
});
const data = await response.json().catch(() => null);
const jwt = (...candidates) => candidates.find(value => typeof value === 'string' && value.split('.').length === 3);
let token = jwt(response.headers.get('set-auth-token'), data?.token, data?.session?.token);
const cookie = (response.headers.getSetCookie?.() || []).map(value => value.split(';')[0]).join('; ');
if (!token && cookie) {
  for (const endpoint of ['/get-session', '/token']) {
    const session = await fetch(auth + endpoint, { redirect: 'error', headers: { Cookie: cookie, Origin: origin }, signal: AbortSignal.timeout(8000) });
    const body = await session.json().catch(() => null);
    token = jwt(session.headers.get('set-auth-token'), body?.token, body?.session?.token);
    if (token) break;
  }
}
console.log(JSON.stringify({ signupStatus: response.status, jwtIssued: !!token,
  code: typeof data?.code === 'string' && /^[A-Z0-9_]{1,60}$/.test(data.code) ? data.code : undefined }));
if (!token) process.exit(1);
const claims = decodeJwt(token);
const gateway = createGateway(env);
const result = await gateway(new Request('http://localhost/api/v1/inference', { method: 'POST',
  headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
  body: JSON.stringify({ version: 1, requestId: randomUUID(), type: 'identity', publicOnly: true, input: {} }),
}));
const raw = await result.text();
const complete = raw.includes('event: complete') && raw.includes('"mode":"hosted"');
console.log(JSON.stringify({ issuerMatches: claims.iss === base.origin, audiencePresent: !!claims.aud,
  gatewayStatus: result.status, gatewayCompleted: complete }));
if (!complete) process.exitCode = 1;
if (cookie) await fetch(auth + '/sign-out', { method: 'POST', redirect: 'error', headers: { Origin: origin, Cookie: cookie },
  signal: AbortSignal.timeout(5000) }).catch(() => {});
