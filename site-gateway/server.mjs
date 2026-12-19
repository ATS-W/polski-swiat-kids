import http from 'node:http';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const HOST = '127.0.0.1';
const PORT = Number(process.env.SITE_GATEWAY_PORT || 4174);
const UPSTREAM = process.env.SITE_GATEWAY_UPSTREAM || 'http://127.0.0.1:4173';
const BASE = '/polski-swiat-kids/';
const COOKIE = 'psk_family_access';
const TTL = 30 * 24 * 60 * 60 * 1000;
const WINDOW = 15 * 60 * 1000;
const LIMIT = 5;
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);

function codePath() {
  const root = process.env.LOCALAPPDATA || join(homedir(), '.local', 'share');
  return resolve(process.env.PSK_SITE_ACCESS_CODE_FILE || join(root, 'PolskiSwiatKids', 'site-access-code.txt'));
}
function equal(a, b) {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(String(b || ''));
  return x.length > 0 && x.length === y.length && timingSafeEqual(x, y);
}
function headers(extra = {}) {
  return { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY', ...extra };
}
function cookies(raw = '') {
  const out = new Map();
  for (const part of String(raw).split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out.set(part.slice(0, i).trim(), part.slice(i + 1).trim());
  }
  return out;
}
function secure(req) {
  return String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase() === 'https';
}
function sameOrigin(req) {
  try {
    const origin = new URL(req.headers.origin);
    return origin.host.toLowerCase() === String(req.headers.host || '').toLowerCase() &&
      origin.protocol === (secure(req) ? 'https:' : 'http:');
  } catch { return false; }
}
function ticket(code, now) {
  const payload = Buffer.from(JSON.stringify({ exp: now + TTL, nonce: randomBytes(16).toString('base64url') })).toString('base64url');
  return payload + '.' + createHmac('sha256', code).update(payload).digest('base64url');
}
function validTicket(value, code, now) {
  if (typeof value !== 'string' || value.length > 512) return false;
  const parts = value.split('.');
  if (parts.length !== 2) return false;
  const expected = createHmac('sha256', code).update(parts[0]).digest();
  let actual;
  try { actual = Buffer.from(parts[1], 'base64url'); } catch { return false; }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return false;
  try {
    const data = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    return Number.isSafeInteger(data.exp) && data.exp > now && data.exp <= now + TTL + 60000 &&
      typeof data.nonce === 'string' && data.nonce.length >= 16;
  } catch { return false; }
}
async function formBody(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 2048) throw Object.assign(new Error('too_large'), { status: 413 });
    chunks.push(chunk);
  }
  if (String(req.headers['content-type'] || '').split(';')[0] !== 'application/x-www-form-urlencoded') {
    throw Object.assign(new Error('bad_type'), { status: 415 });
  }
  return new URLSearchParams(Buffer.concat(chunks).toString('utf8'));
}
function gate(res, invalid = false) {
  const message = invalid ? '<p role="alert">Код не принят. Проверь его и попробуй ещё раз.</p>' : '';
  const body = '<!doctype html><html lang="ru"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">' +
    '<title>Leo’s Language World — семейный доступ</title><style>' +
    'body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:#f3f7ff;font-family:system-ui,sans-serif;color:#203047}' +
    'main{width:min(100%,420px);box-sizing:border-box;background:white;border-radius:24px;padding:32px;box-shadow:0 12px 40px #18345b18}' +
    'input,button{box-sizing:border-box;width:100%;padding:14px;border-radius:12px;font:inherit}input{border:1px solid #b9c7d9}button{margin-top:16px;border:0;background:#2877d4;color:white;font-weight:700}' +
    '</style></head><body><main><h1>Добро пожаловать в мир Лео!</h1>' +
    '<p>Этот сайт предназначен для вашей семьи. Введите семейный код доступа.</p>' + message +
    '<form method="post" action="' + BASE + '__site-access/login">' +
    '<label for="code">Семейный код</label><input id="code" name="code" type="password" minlength="32" maxlength="128" autocomplete="current-password" required autofocus>' +
    '<button type="submit">Продолжить</button></form></main></body></html>';
  res.writeHead(401, headers({
    'Content-Type': 'text/html; charset=utf-8', 'Content-Length': Buffer.byteLength(body), 'Cache-Control': 'no-store',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"
  }));
  res.end(body);
}

export async function createSiteGateway(options = {}) {
  const code = String(options.accessCode || '').trim();
  if (code.length < 32) throw new Error('Family access code is missing or too short; gateway startup is blocked.');
  const upstream = new URL(options.upstream || UPSTREAM);
  if (upstream.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(upstream.hostname)) {
    throw new Error('Site gateway upstream must be an HTTP loopback address.');
  }
  const now = options.now || Date.now;
  const buckets = new Map();
  const maxAttempts = options.loginLimit || LIMIT;
  const windowMs = options.loginWindowMs || WINDOW;
  function allow(ip) {
    const time = now();
    let item = buckets.get(ip);
    if (!item || time - item.start >= windowMs) item = { start: time, count: 0 };
    item.count++;
    buckets.set(ip, item);
    if (buckets.size > 2000) for (const [key, value] of buckets) if (time - value.start >= windowMs) buckets.delete(key);
    return item.count <= maxAttempts;
  }
  function isAuthenticated(req) {
    return validTicket(cookies(req.headers.cookie).get(COOKIE), code, now());
  }
  async function handle(req, res) {
    const url = new URL(req.url || '/', 'http://gateway.local');
    let path;
    try { path = decodeURIComponent(url.pathname); }
    catch { res.writeHead(400, headers()); return res.end('Bad request'); }
    if (path === BASE.slice(0, -1)) {
      res.writeHead(308, headers({ Location: BASE, 'Cache-Control': 'no-store' }));
      return res.end();
    }
    if (!path.startsWith(BASE)) {
      res.writeHead(404, headers({ 'Cache-Control': 'no-store' }));
      return res.end('Not found');
    }
    if (path.split('/').some(part => part === '.' || part === '..')) {
      res.writeHead(400, headers({ 'Cache-Control': 'no-store' }));
      return res.end('Bad request');
    }
    const login = BASE + '__site-access/login';
    const logout = BASE + '__site-access/logout';
    if (path === login && req.method === 'POST') {
      if (!sameOrigin(req)) { res.writeHead(403, headers({ 'Cache-Control': 'no-store' })); return res.end('Forbidden'); }
      const ip = String(req.headers['cf-connecting-ip'] || req.socket.remoteAddress || 'unknown');
      if (!allow(ip)) { res.writeHead(429, headers({ 'Cache-Control': 'no-store', 'Retry-After': '900' })); return res.end('Too many attempts'); }
      let form;
      try { form = await formBody(req); }
      catch (error) { res.writeHead(error.status || 400, headers({ 'Cache-Control': 'no-store' })); return res.end('Invalid request'); }
      if (!equal(form.get('code'), code)) return gate(res, true);
      const secureCookie = secure(req) ? '; Secure' : '';
      res.writeHead(303, headers({
        Location: BASE, 'Cache-Control': 'no-store',
        'Set-Cookie': COOKIE + '=' + ticket(code, now()) + '; Path=' + BASE + '; Max-Age=' +
          Math.floor(TTL / 1000) + '; HttpOnly; SameSite=Strict' + secureCookie
      }));
      return res.end();
    }
    if (path === logout && req.method === 'POST') {
      if (!sameOrigin(req)) { res.writeHead(403, headers({ 'Cache-Control': 'no-store' })); return res.end('Forbidden'); }
      res.writeHead(303, headers({
        Location: BASE, 'Cache-Control': 'no-store',
        'Set-Cookie': COOKIE + '=; Path=' + BASE + '; Max-Age=0; HttpOnly; SameSite=Strict' + (secure(req) ? '; Secure' : '')
      }));
      return res.end();
    }
    if (!['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(405, headers({ 'Allow': 'GET, HEAD', 'Cache-Control': 'no-store' }));
      return res.end('Method not allowed');
    }
    if (!isAuthenticated(req)) return gate(res);

    const proxyHeaders = { ...req.headers };
    delete proxyHeaders.cookie;
    delete proxyHeaders.authorization;
    delete proxyHeaders.connection;
    const target = new URL(req.url || '/', upstream);
    const proxy = http.request({
      hostname: upstream.hostname, port: upstream.port || 80, method: req.method,
      path: target.pathname + target.search,
      headers: { ...proxyHeaders, host: req.headers.host || upstream.host },
      timeout: 30000
    }, upstreamResponse => {
      res.writeHead(upstreamResponse.statusCode || 502, headers(upstreamResponse.headers));
      upstreamResponse.pipe(res);
    });
    proxy.on('timeout', () => proxy.destroy(new Error('upstream_timeout')));
    proxy.on('error', () => {
      if (!res.headersSent) {
        const body = 'Website is temporarily unavailable.';
        res.writeHead(502, headers({ 'Content-Type': 'text/plain; charset=utf-8', 'Content-Length': Buffer.byteLength(body), 'Cache-Control': 'no-store' }));
        res.end(body);
      } else res.destroy();
    });
    req.pipe(proxy);
  }
  const server = http.createServer((req, res) => {
    void handle(req, res).catch(() => {
      if (!res.headersSent) { res.writeHead(500, headers({ 'Cache-Control': 'no-store' })); res.end('Internal gateway error'); }
      else res.destroy();
    });
  });
  return Object.freeze({
    server,
    listen(port = Number(options.port || PORT), host = options.host || HOST) {
      if (!LOOPBACK_HOSTS.has(String(host).toLowerCase())) {
        return Promise.reject(new Error('Site access gateway must listen on a loopback address only.'));
      }
      return new Promise((resolveListen, reject) => {
        const onError = error => { server.off('listening', onListening); reject(error); };
        const onListening = () => { server.off('error', onError); resolveListen(server.address()); };
        server.once('error', onError); server.once('listening', onListening); server.listen(port, host);
      });
    },
    close() {
      if (!server.listening) return Promise.resolve();
      return new Promise((resolveClose, reject) => server.close(error => error ? reject(error) : resolveClose()));
    }
  });
}

async function main() {
  const code = (await readFile(codePath(), 'utf8')).trim();
  const gateway = await createSiteGateway({ accessCode: code });
  const address = await gateway.listen();
  console.log('Leo family site access gateway listening on http://' + HOST + ':' + address.port);
  console.log('The gateway is loopback-only. The Cloudflare site tunnel must target this gateway, not Vite Preview.');
  const stop = async () => { try { await gateway.close(); } finally { process.exit(0); } };
  process.on('SIGINT', stop); process.on('SIGTERM', stop);
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(error => { console.error('[site-gateway] startup failed:', error.message); process.exitCode = 1; });
}
