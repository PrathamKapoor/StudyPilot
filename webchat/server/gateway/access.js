import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { createRemoteJWKSet, customFetch, jwtVerify } from 'jose';
import { neon } from '@neondatabase/serverless';
import { GatewayError } from './providers.js';

const denied = () => new GatewayError('unauthorized', 'Sign in to use online inference.', { status: 401 });
const unavailable = () => new GatewayError('gateway_not_configured', 'Online inference is not configured.', { status: 503, recoverable: true });
export const isRequestId = value => typeof value === 'string'
  && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

export function createAuthenticator(env, { keys } = {}) {
  const development = env.STUDYPILOT_GATEWAY_MODE === 'development';
  let verifyWith, issuer;
  const base = env.NEON_AUTH_URL || env.STUDYPILOT_NEON_NEON_AUTH_BASE_URL;
  if (base) {
    const auth = new URL(base);
    if (auth.protocol !== 'https:' || auth.port || auth.username || auth.password || auth.search || auth.hash
        || !auth.hostname.endsWith('.neon.tech')) throw unavailable();
    const authPath = auth.pathname.replace(/\/$/, '');
    const jwks = new URL(env.NEON_AUTH_JWKS_URL || env.STUDYPILOT_NEON_NEON_AUTH_JWKS_URL || auth.href.replace(/\/$/, '') + '/.well-known/jwks.json');
    if (jwks.origin !== auth.origin || jwks.username || jwks.password || jwks.hash || jwks.search
        || ![authPath + '/.well-known/jwks.json', authPath + '/jwks'].includes(jwks.pathname)) throw unavailable();
    issuer = auth.origin;
    verifyWith = keys || createRemoteJWKSet(jwks, {
      timeoutDuration: 4500, cooldownDuration: 10_000,
      [customFetch]: (url, options) => fetch(url, { ...options, redirect: 'error' }),
    });
  }
  const token = development && env.STUDYPILOT_GATEWAY_DEV_TOKEN;
  const dev = typeof token === 'string' && /^[A-Za-z0-9_-]{32,128}$/.test(token);
  return async header => {
    if (!verifyWith && !dev) throw unavailable();
    const match = typeof header === 'string' && header.length < 5000 && header.match(/^Bearer ([A-Za-z0-9_.-]+)$/i);
    if (!match) throw denied();
    if (dev && token.length === match[1].length && timingSafeEqual(Buffer.from(token), Buffer.from(match[1]))) {
      return { subject: 'development', mode: 'development' };
    }
    if (!verifyWith) throw denied();
    try {
      const { payload } = await jwtVerify(match[1], verifyWith, {
        issuer, ...(env.NEON_AUTH_AUDIENCE ? { audience: env.NEON_AUTH_AUDIENCE } : {}),
        algorithms: ['EdDSA', 'RS256', 'ES256'], requiredClaims: ['sub', 'iat', 'exp'], clockTolerance: '10s',
        maxTokenAge: '1h',
      });
      if (typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 200) throw denied();
      return { subject: issuer + ':' + payload.sub, mode: 'hosted' };
    } catch (error) {
      if (error?.code === 'ERR_JWKS_TIMEOUT' || error instanceof TypeError) throw unavailable();
      throw denied();
    }
  };
}

const reasons = {
  duplicate: [409, 'request_duplicate', 'This request ID was already used.'],
  limited: [429, 'rate_limit', 'Online study has reached a request limit. Your local lessons are still available.'],
  global_limited: [429, 'global_request_limit', 'The shared online study allocation has been reached. Continue with your downloaded lessons.'],
  learner_limited: [429, 'learner_request_limit', 'You have made several requests in a short time. Your course work is still available.'],
  active: [429, 'request_active', 'Your previous request is still finishing.'],
};
function checkResult(value, retryAfterSeconds) {
  if (value === 'ok') return;
  const reason = Object.hasOwn(reasons, value) ? reasons[value] : null;
  if (!reason) throw unavailable();
  const [status, code, message] = reason;
  throw new GatewayError(code, message, { status, recoverable: true, retryAfterSeconds });
}

export function memoryGate({ now = Date.now, perMinute = 6, daily = 100 } = {}) {
  const leases = new Map();
  return {
    async reserve(subject, id) {
      const time = now(), key = subject + ':' + id;
      for (const [entry, lease] of leases) if (lease.at <= time - 86400000) leases.delete(entry);
      if (leases.has(key)) return checkResult('duplicate');
      const all = [...leases.values()], own = all.filter(row => row.subject === subject), recent = own.filter(row => row.at > time - 60000);
      const globalWait = all.length >= daily ? Math.min(...all.map(row => row.at)) + 86400000 - time : 0;
      const learnerWait = recent.length >= perMinute ? Math.min(...recent.map(row => row.at)) + 60000 - time : 0;
      if (globalWait || learnerWait) {
        return checkResult(globalWait ? 'global_limited' : 'learner_limited', Math.ceil(Math.max(globalWait, learnerWait) / 1000));
      }
      if (own.some(row => row.active && row.at > time - 75000)) return checkResult('active');
      leases.set(key, { at: time, subject, active: true });
    },
    async release(subject, id) {
      const lease = leases.get(subject + ':' + id);
      if (lease) lease.active = false;
    },
  };
}

const DETAIL_REDISCOVERY_MS = 60_000;

export function createQuota(env, connect = neon, now = Date.now) {
  const url = env.NEON_DATABASE_URL || env.STUDYPILOT_NEON_DATABASE_URL, secret = env.STUDYPILOT_QUOTA_SUBJECT_KEY;
  if (!url && env.STUDYPILOT_GATEWAY_MODE === 'development') return memoryGate();
  if (!url || typeof secret !== 'string' || secret.length < 32) throw unavailable();
  const database = new URL(url);
  if (database.protocol !== 'postgresql:' || !database.hostname.endsWith('.neon.tech')) throw unavailable();
  const sql = connect(url);
  let detailRetryAt = 0;
  let rediscovering = false;
  const subjectHash = value => createHmac('sha256', secret).update(value).digest('hex');
  const execute = async (statement, args, optional = false) => {
    try { return await sql.query(statement, args, { fetchOptions: { signal: AbortSignal.timeout(6500) } }); }
    catch (error) {
      if (optional && error?.code === '42883') return null;
      if (optional && error?.code === '42501') {
        const [permission] = await execute("select has_function_privilege(current_user, 'studypilot_gateway.reserve_detail(text,uuid)', 'execute') as allowed", []);
        if (permission?.allowed === false) return null;
      }
      throw unavailable();
    }
  };
  return {
    meter(subject, operation) {
      const subjectKey = subjectHash(subject);
      return {
        async reserve(reserved) {
          if (!Number.isInteger(reserved) || reserved < 1 || reserved > 900) {
            throw new GatewayError('capacity_request_too_large', 'This request is too large for the available online study allocation. Try a smaller topic.', { status: 422, recoverable: true });
          }
          const id = randomUUID();
          const [row] = await execute(`select studypilot_gateway.reserve_cloudflare($1, $2::uuid, $3::integer, $4) as result,
            ceil(extract(epoch from (date_trunc('day', statement_timestamp() at time zone 'UTC') + interval '1 day'
              - (statement_timestamp() at time zone 'UTC'))))::integer as retry_after_seconds`,
            [subjectKey,id,reserved,operation]);
          if (row?.result === 'limited') {
            throw new GatewayError('provider_quota', 'Today’s online study allocation has been reached. Continue with your downloaded lessons.',
              { status: 429, recoverable: true, retryAfterSeconds: row.retry_after_seconds });
          }
          if (row?.result !== 'ok') throw unavailable();
          return id;
        },
        async reconcile(id, estimate) {
          await execute('select studypilot_gateway.reconcile_cloudflare($1, $2::uuid, $3::integer)', [subjectKey,id,estimate]);
        },
      };
    },
    async reserve(subject, id) {
      const args = [subjectHash(subject), id];
      if (detailRetryAt === 0 || (!rediscovering && now() >= detailRetryAt)) {
        const isRediscovery = detailRetryAt !== 0;
        if (isRediscovery) rediscovering = true;
        try {
          const rows = await execute('select studypilot_gateway.reserve_detail($1, $2::uuid) as result', args, true);
          detailRetryAt = rows ? 0 : now() + DETAIL_REDISCOVERY_MS;
          if (rows) return checkResult(rows[0]?.result?.reason, rows[0]?.result?.retryAfterSeconds);
        } finally {
          if (isRediscovery) rediscovering = false;
        }
      }
      const [row] = await execute('select studypilot_gateway.reserve($1, $2::uuid) as result', args);
      checkResult(row?.result);
    },
    async release(subject, id) {
      await execute('select studypilot_gateway.release($1, $2::uuid)', [subjectHash(subject), id]);
    },
  };
}
