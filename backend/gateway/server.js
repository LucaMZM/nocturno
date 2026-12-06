import { createServer, request } from 'node:http';
import { pathToFileURL } from 'node:url';

const CORE_HEADERS = [
  'content-type', 'accept', 'user-agent', 'cookie', 'origin', 'referer',
  'x-nocturno-csrf', 'sec-fetch-site', 'stripe-signature', 'authorization',
  'idempotency-key', 'purpose', 'sec-purpose',
];
const AI_HEADERS = ['content-type', 'accept', 'user-agent'];
const HOP_HEADERS = [
  'connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization',
  'te', 'trailer', 'transfer-encoding', 'upgrade',
];

function route(url) {
  const raw = url.split('?')[0];
  if (!raw.startsWith('/api/') || /%2f|%5c|\\\\/i.test(raw)) return null;
  let path;
  try { path = decodeURIComponent(raw); } catch { return null; }
  if (/[\\\\%\x00-\x1f\x7f]/.test(path) || path.split('/').some(part => part === '.' || part === '..')) return null;
  const lower = path.toLowerCase();
  if (lower.startsWith('/api/catalog-context')) return null;
  if (lower === '/api/yomogan' || lower.startsWith('/api/yomogan/')) {
    return /^\/api\/yomogan\/(chat|config)$/.test(raw) ? 'ai' : null;
  }
  return 'core';
}

function responseHeaders(incoming, isAi) {
  const headers = { ...incoming.headers };
  const connection = String(headers.connection ?? '').split(',').map(value => value.trim().toLowerCase());
  for (const key of [...HOP_HEADERS, ...connection]) delete headers[key];
  if (isAi) delete headers['set-cookie'];
  return headers;
}

function unavailable(res) {
  if (res.destroyed || res.writableEnded) return;
  if (res.headersSent) { res.destroy(); return; }
  res.writeHead(502, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ error: {
    code: 'SERVICE_UNAVAILABLE', message: 'Servicio temporalmente no disponible',
  } }));
}

export function createGateway({
  core = 'http://127.0.0.1:3000', ai = 'http://127.0.0.1:3001',
  timeout = 70000, aiTimeout = 240000,
} = {}) {
  const targets = { core: new URL(core), ai: new URL(ai) };
  for (const target of Object.values(targets)) {
    if (target.protocol !== 'http:') throw new Error('Gateway upstream must use HTTP');
  }
  return createServer((req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    const service = route(req.url);
    if (!service) { res.writeHead(404); res.end(); return; }
    const isAi = service === 'ai';
    const limit = isAi ? 16384 : 1048576;
    let size = 0;
    const chunks = [];
    let rejected = false;
    let upstream;

    function rejectBody() {
      if (rejected) return;
      rejected = true;
      chunks.length = 0;
      res.writeHead(413, { connection: 'close' });
      res.end();
      req.resume();
    }

    if (Number(req.headers['content-length']) > limit) { rejectBody(); return; }
    req.on('data', chunk => {
      if (rejected) return;
      size += chunk.length;
      if (size > limit) rejectBody();
      else chunks.push(chunk);
    });
    req.on('aborted', () => upstream?.destroy());
    req.on('error', () => { upstream?.destroy(); res.destroy(); });
    res.on('close', () => upstream?.destroy());
    req.on('end', () => {
      if (rejected || res.destroyed) return;
      const allowed = [...(isAi ? AI_HEADERS : CORE_HEADERS)];
      if (!isAi && req.method === 'OPTIONS') {
        allowed.push('access-control-request-method', 'access-control-request-headers');
      }
      const headers = {};
      for (const key of allowed) if (req.headers[key]) headers[key] = req.headers[key];
      if (size || req.headers['content-length'] !== undefined) headers['content-length'] = size;

      const target = targets[service];
      upstream = request({
        hostname: target.hostname, port: target.port, path: req.url,
        method: req.method, headers, timeout: isAi ? aiTimeout : timeout,
      }, incoming => {
        if (res.destroyed) { incoming.destroy(); return; }
        incoming.on('error', () => unavailable(res));
        incoming.on('aborted', () => unavailable(res));
        res.writeHead(incoming.statusCode, responseHeaders(incoming, isAi));
        incoming.pipe(res);
      });
      upstream.on('timeout', () => {
        upstream.destroy();
        unavailable(res);
      });
      upstream.on('error', () => unavailable(res));
      upstream.end(Buffer.concat(chunks, size));
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.GATEWAY_PORT ?? 4000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('GATEWAY_PORT debe estar entre 1 y 65535');
  createGateway({core:process.env.CORE_URL, ai:process.env.AI_URL})
    .listen(port, process.env.GATEWAY_HOST ?? '127.0.0.1', () => console.log(`Gateway preparado en puerto ${port}`));
}
