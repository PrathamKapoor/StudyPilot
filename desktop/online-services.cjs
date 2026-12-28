'use strict';

const { configureGateway } = require('./gateway-client.cjs');
const production = Object.freeze(require('./production-services.json'));
const productionAuthHost = new URL(production.authUrl).hostname;

function onlineServices(packaged, env = process.env) {
  if (packaged) return production;

  let gatewayUrl = null;
  let authUrl = null;
  try {
    const value = configureGateway(env.STUDYPILOT_GATEWAY_URL);
    if (value) {
      const configured = new URL(value);
      if (configured.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(configured.hostname)) {
        gatewayUrl = configured.href;
      }
    }
  } catch {}
  if (env.STUDYPILOT_NEON_AUTH_URL) {
    try {
      const configured = new URL(env.STUDYPILOT_NEON_AUTH_URL);
      if (configured.hostname !== productionAuthHost) authUrl = configured.href;
    } catch {}
  }
  return { gatewayUrl, authUrl, authOrigin: env.STUDYPILOT_AUTH_ORIGIN };
}

function isDevelopmentToken(token, authUrl) {
  if (typeof token !== 'string' || token.length > 4800) return false;
  if (/^[A-Za-z0-9_-]{32,128}$/.test(token)) return true;
  if (!authUrl || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) return false;
  try {
    // This is only a destination check. The development gateway authenticates the signed token.
    const { iss } = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    const issuer = new URL(authUrl);
    return issuer.hostname !== productionAuthHost && iss === issuer.origin;
  } catch {
    return false;
  }
}

module.exports = { onlineServices, isDevelopmentToken };
