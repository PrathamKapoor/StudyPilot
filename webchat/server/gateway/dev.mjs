import { createServer } from 'node:http';
import handler from '../../api/v1/inference.js';

const port = Number(process.env.STUDYPILOT_GATEWAY_PORT || 3015);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('Choose a local gateway port between 1024 and 65535.');
if (process.env.STUDYPILOT_GATEWAY_MODE !== 'development') throw Error('Enable the gateway in development mode first.');
const server = createServer((request, response) => {
  if (request.headers.host !== '127.0.0.1:' + port || request.url !== '/api/v1/inference') {
    response.writeHead(404, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' }).end('Not found');
    return;
  }
  handler(request, response).catch(() => {
    if (!response.headersSent) response.writeHead(503, { 'Cache-Control': 'no-store' }).end();
    else response.destroy();
  });
});
server.requestTimeout = 65_000;
server.listen(port, '127.0.0.1', () => console.log('StudyPilot gateway listening on 127.0.0.1:' + port));
