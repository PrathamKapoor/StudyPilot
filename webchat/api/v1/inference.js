import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGateway } from '../../server/gateway/handler.js';

const gateway = createGateway();
export default function handler(req, res) { return streamGateway(req, res); }

export async function streamGateway(req, res, verifiedIdentity) {
  if (res.destroyed) return;
  const controller = new AbortController();
  res.once('close', () => { if (!res.writableFinished) controller.abort(); });
  const origin = new URL('https://gateway.studypilot.invalid');
  const headers = new Headers();
  for (const key of ['content-type', 'content-length', ...(verifiedIdentity ? [] : ['authorization'])]) {
    if (typeof req.headers[key] === 'string') headers.set(key, req.headers[key]);
  }
  const data = req.method !== 'POST' ? undefined : req.body === undefined
    ? Readable.toWeb(req) : typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
  const request = new Request(origin, { method: req.method, headers, body: data, duplex: 'half', signal: controller.signal });
  const response = await gateway(request, verifiedIdentity);
  res.statusCode = response.status;
  for (const [key, value] of response.headers) res.setHeader(key, value);
  if (!response.body) { res.end(); return; }
  try { await pipeline(Readable.fromWeb(response.body), res, { signal: controller.signal }); }
  catch { if (!res.destroyed) res.destroy(); }
}
