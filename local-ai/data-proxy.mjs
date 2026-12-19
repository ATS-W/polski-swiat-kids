import { timingSafeEqual } from 'node:crypto';

const MAX_BODY_BYTES = 256 * 1024;
const REQUEST_TIMEOUT_MS = 20_000;
const CHILD_ID = '[0-9a-f-]{36}';

const ROUTES = [
  ['POST', /^\/auth\/register$/],
  ['POST', /^\/auth\/login$/],
  ['GET', /^\/auth\/me$/],
  ['POST', /^\/auth\/logout$/],
  ['GET', /^\/children$/],
  ['POST', /^\/children$/],
  ['POST', /^\/invitations\/accept$/],
  ['POST', new RegExp('^/children/' + CHILD_ID + '/leo-session
  ['DELETE', new RegExp('^/children/' + CHILD_ID + '$', 'i')],
  ['POST', new RegExp('^/children/' + CHILD_ID + '/invitations$', 'i')],
  ['GET', new RegExp('^/children/' + CHILD_ID + '/progress$', 'i')],
  ['PUT', new RegExp('^/children/' + CHILD_ID + '/progress$', 'i')]
];

function matchesSecret(supplied, expected) {
  if (!supplied || !expected) return false;
  const a = Buffer.from(String(supplied));
  const b = Buffer.from(String(expected));
  return a.length === b.length && timingSafeEqual(a, b);
}

function reply(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(JSON.stringify(data));
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw Object.assign(new Error('request_too_large'), { status: 413 });
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export function createDataProxy(options = {}) {
  const workerSecret = options.workerSecret ?? process.env.AI_PROXY_SECRET ?? '';
  const dataProxySecret = options.dataProxySecret ?? process.env.PSK_DATA_PROXY_SECRET ?? '';
  const configuredUrl = options.dataApiUrl ?? process.env.PSK_DATA_API_URL ?? 'http://127.0.0.1:8789';
  const parsedDataApiUrl = new URL(configuredUrl);
  if (parsedDataApiUrl.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(parsedDataApiUrl.hostname) || parsedDataApiUrl.username || parsedDataApiUrl.password || parsedDataApiUrl.pathname !== '/' || parsedDataApiUrl.search || parsedDataApiUrl.hash) {
    throw new Error('PSK_DATA_API_URL must be a plain HTTP loopback origin.');
  }
  const dataApiUrl = parsedDataApiUrl.origin;
  const fetchImpl = options.fetchImpl ?? fetch;

  return async function proxyDataRequest(req, res) {
    if (!matchesSecret(req.headers['x-worker-secret'], workerSecret)) {
      return reply(res, workerSecret ? 401 : 503, { error: workerSecret ? 'gateway_auth_failed' : 'gateway_secret_not_configured' });
    }
    if (!dataProxySecret) return reply(res, 503, { error: 'data_proxy_secret_not_configured' });

    const url = new URL(req.url || '/', 'http://localhost');
    if (!url.pathname.startsWith('/api/data/')) return reply(res, 404, { error: 'not_found' });
    const routePath = url.pathname.slice('/api/data'.length);
    const targetPath = '/api' + routePath;
    if (!ROUTES.some(([method, pattern]) => method === req.method && pattern.test(routePath))) {
      return reply(res, 404, { error: 'not_found' });
    }

    try {
      const body = ['GET', 'HEAD'].includes(req.method) ? undefined : await readBody(req);
      const headers = {
        'X-Data-Proxy-Secret': dataProxySecret,
        Accept: 'application/json'
      };
      if (req.headers.authorization) headers.Authorization = req.headers.authorization;
      if (req.headers['content-type']) headers['Content-Type'] = req.headers['content-type'];

      const response = await fetchImpl(dataApiUrl + targetPath + url.search, {
        method: req.method,
        headers,
        body,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
      });
      const text = await response.text();
      res.writeHead(response.status, {
        'Content-Type': response.headers.get('content-type') || 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
      });
      res.end(text);
    } catch (error) {
      const status = Number.isInteger(error.status) ? error.status : error.name === 'TimeoutError' ? 504 : 502;
      return reply(res, status, { error: status === 413 ? 'request_too_large' : 'data_service_unavailable' });
    }
  };
}
, 'i')],
  ['POST', /^\/leo-session\/verify$/],
  ['PATCH', new RegExp('^/children/' + CHILD_ID + '
  ['DELETE', new RegExp('^/children/' + CHILD_ID + '$', 'i')],
  ['POST', new RegExp('^/children/' + CHILD_ID + '/invitations$', 'i')],
  ['GET', new RegExp('^/children/' + CHILD_ID + '/progress$', 'i')],
  ['PUT', new RegExp('^/children/' + CHILD_ID + '/progress$', 'i')]
];

function matchesSecret(supplied, expected) {
  if (!supplied || !expected) return false;
  const a = Buffer.from(String(supplied));
  const b = Buffer.from(String(expected));
  return a.length === b.length && timingSafeEqual(a, b);
}

function reply(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(JSON.stringify(data));
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw Object.assign(new Error('request_too_large'), { status: 413 });
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export function createDataProxy(options = {}) {
  const workerSecret = options.workerSecret ?? process.env.AI_PROXY_SECRET ?? '';
  const dataProxySecret = options.dataProxySecret ?? process.env.PSK_DATA_PROXY_SECRET ?? '';
  const configuredUrl = options.dataApiUrl ?? process.env.PSK_DATA_API_URL ?? 'http://127.0.0.1:8789';
  const parsedDataApiUrl = new URL(configuredUrl);
  if (parsedDataApiUrl.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(parsedDataApiUrl.hostname) || parsedDataApiUrl.username || parsedDataApiUrl.password || parsedDataApiUrl.pathname !== '/' || parsedDataApiUrl.search || parsedDataApiUrl.hash) {
    throw new Error('PSK_DATA_API_URL must be a plain HTTP loopback origin.');
  }
  const dataApiUrl = parsedDataApiUrl.origin;
  const fetchImpl = options.fetchImpl ?? fetch;

  return async function proxyDataRequest(req, res) {
    if (!matchesSecret(req.headers['x-worker-secret'], workerSecret)) {
      return reply(res, workerSecret ? 401 : 503, { error: workerSecret ? 'gateway_auth_failed' : 'gateway_secret_not_configured' });
    }
    if (!dataProxySecret) return reply(res, 503, { error: 'data_proxy_secret_not_configured' });

    const url = new URL(req.url || '/', 'http://localhost');
    if (!url.pathname.startsWith('/api/data/')) return reply(res, 404, { error: 'not_found' });
    const routePath = url.pathname.slice('/api/data'.length);
    const targetPath = '/api' + routePath;
    if (!ROUTES.some(([method, pattern]) => method === req.method && pattern.test(routePath))) {
      return reply(res, 404, { error: 'not_found' });
    }

    try {
      const body = ['GET', 'HEAD'].includes(req.method) ? undefined : await readBody(req);
      const headers = {
        'X-Data-Proxy-Secret': dataProxySecret,
        Accept: 'application/json'
      };
      if (req.headers.authorization) headers.Authorization = req.headers.authorization;
      if (req.headers['content-type']) headers['Content-Type'] = req.headers['content-type'];

      const response = await fetchImpl(dataApiUrl + targetPath + url.search, {
        method: req.method,
        headers,
        body,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
      });
      const text = await response.text();
      res.writeHead(response.status, {
        'Content-Type': response.headers.get('content-type') || 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
      });
      res.end(text);
    } catch (error) {
      const status = Number.isInteger(error.status) ? error.status : error.name === 'TimeoutError' ? 504 : 502;
      return reply(res, status, { error: status === 413 ? 'request_too_large' : 'data_service_unavailable' });
    }
  };
}
, 'i')],
  ['DELETE', new RegExp('^/children/' + CHILD_ID + '$', 'i')],
  ['POST', new RegExp('^/children/' + CHILD_ID + '/invitations$', 'i')],
  ['GET', new RegExp('^/children/' + CHILD_ID + '/progress$', 'i')],
  ['PUT', new RegExp('^/children/' + CHILD_ID + '/progress$', 'i')]
];

function matchesSecret(supplied, expected) {
  if (!supplied || !expected) return false;
  const a = Buffer.from(String(supplied));
  const b = Buffer.from(String(expected));
  return a.length === b.length && timingSafeEqual(a, b);
}

function reply(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(JSON.stringify(data));
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw Object.assign(new Error('request_too_large'), { status: 413 });
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export function createDataProxy(options = {}) {
  const workerSecret = options.workerSecret ?? process.env.AI_PROXY_SECRET ?? '';
  const dataProxySecret = options.dataProxySecret ?? process.env.PSK_DATA_PROXY_SECRET ?? '';
  const configuredUrl = options.dataApiUrl ?? process.env.PSK_DATA_API_URL ?? 'http://127.0.0.1:8789';
  const parsedDataApiUrl = new URL(configuredUrl);
  if (parsedDataApiUrl.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(parsedDataApiUrl.hostname) || parsedDataApiUrl.username || parsedDataApiUrl.password || parsedDataApiUrl.pathname !== '/' || parsedDataApiUrl.search || parsedDataApiUrl.hash) {
    throw new Error('PSK_DATA_API_URL must be a plain HTTP loopback origin.');
  }
  const dataApiUrl = parsedDataApiUrl.origin;
  const fetchImpl = options.fetchImpl ?? fetch;

  return async function proxyDataRequest(req, res) {
    if (!matchesSecret(req.headers['x-worker-secret'], workerSecret)) {
      return reply(res, workerSecret ? 401 : 503, { error: workerSecret ? 'gateway_auth_failed' : 'gateway_secret_not_configured' });
    }
    if (!dataProxySecret) return reply(res, 503, { error: 'data_proxy_secret_not_configured' });

    const url = new URL(req.url || '/', 'http://localhost');
    if (!url.pathname.startsWith('/api/data/')) return reply(res, 404, { error: 'not_found' });
    const routePath = url.pathname.slice('/api/data'.length);
    const targetPath = '/api' + routePath;
    if (!ROUTES.some(([method, pattern]) => method === req.method && pattern.test(routePath))) {
      return reply(res, 404, { error: 'not_found' });
    }

    try {
      const body = ['GET', 'HEAD'].includes(req.method) ? undefined : await readBody(req);
      const headers = {
        'X-Data-Proxy-Secret': dataProxySecret,
        Accept: 'application/json'
      };
      if (req.headers.authorization) headers.Authorization = req.headers.authorization;
      if (req.headers['content-type']) headers['Content-Type'] = req.headers['content-type'];

      const response = await fetchImpl(dataApiUrl + targetPath + url.search, {
        method: req.method,
        headers,
        body,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
      });
      const text = await response.text();
      res.writeHead(response.status, {
        'Content-Type': response.headers.get('content-type') || 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
      });
      res.end(text);
    } catch (error) {
      const status = Number.isInteger(error.status) ? error.status : error.name === 'TimeoutError' ? 504 : 502;
      return reply(res, status, { error: status === 413 ? 'request_too_large' : 'data_service_unavailable' });
    }
  };
}
