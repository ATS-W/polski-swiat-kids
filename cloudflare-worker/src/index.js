const GITHUB_PAGES_ORIGIN = 'https://ats-w.github.io';
const MAX_BODY_BYTES = 10_000;
const MAX_DATA_BODY_BYTES = 256 * 1024;
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 12;
const AUTH_FAILURE_LIMIT = 5;
const DATA_RATE_LIMIT = 120;
const buckets = new Map();

function isAllowedOrigin(origin) {
  if (origin === GITHUB_PAGES_ORIGIN) return true;
  if (['http://localhost:5173', 'http://localhost:4173', 'http://127.0.0.1:5173', 'http://127.0.0.1:4173'].includes(origin)) return true;
  // Cloudflare Quick Tunnels use a single hostname directly under trycloudflare.com.
  return /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/i.test(origin);
}

function cors(origin) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Child-Code',
    'Access-Control-Max-Age': '600',
    'Vary': 'Origin'
  };
}

function equalSecret(a, b) {
  const x = new TextEncoder().encode(String(a || ''));
  const y = new TextEncoder().encode(String(b || ''));
  let diff = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0 && n > 0;
}

function allowed(ip, limit = RATE_LIMIT, namespace = 'tutor') {
  const now = Date.now();
  const key = namespace + ':' + ip;
  let item = buckets.get(key);
  if (!item || now - item.start >= RATE_WINDOW_MS) item = { start: now, count: 0 };
  item.count++;
  buckets.set(key, item);
  if (buckets.size > 2000) {
    for (const [bucketKey, value] of buckets) {
      if (now - value.start >= RATE_WINDOW_MS) buckets.delete(bucketKey);
    }
  }
  return item.count <= limit;
}

function noStore(headers) {
  return { ...headers, 'Cache-Control': 'no-store' };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    if (!isAllowedOrigin(origin)) return new Response('Forbidden', { status: 403 });

    const headers = cors(origin);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });

    const url = new URL(request.url);
    const pathname = url.pathname;
    const isDataRoute = pathname.startsWith('/api/data/');
    if (!isDataRoute && (request.method !== 'POST' || !['/api/tutor', '/api/connect'].includes(pathname))) {
      return Response.json({ error: 'Not found' }, { status: 404, headers });
    }

    if (!env.LOCAL_AI_SECRET || !env.LOCAL_AI_ORIGIN) {
      return Response.json({ error: 'AI gateway is not configured' }, { status: 503, headers });
    }

    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';

    // Parent-account routes use their own bearer-session authentication at the data API.
    // The shared child access code is deliberately not required for parent login/sync.
    if (isDataRoute) {
      if (!allowed(ip, DATA_RATE_LIMIT, 'data')) {
        return Response.json({ error: 'Zbyt wiele żądań. Spróbuj ponownie za chwilę.' }, { status: 429, headers });
      }
      const body = ['GET', 'HEAD'].includes(request.method) ? undefined : await request.arrayBuffer();
      if (body && body.byteLength > MAX_DATA_BODY_BYTES) {
        return Response.json({ error: 'Żądanie jest zbyt duże.' }, { status: 413, headers });
      }
      if (typeof env.DATA_PROXY_SECRET !== 'string' || env.DATA_PROXY_SECRET.length < 32) {
        return Response.json({ error: 'Parent data gateway is not configured.' }, { status: 503, headers: noStore(headers) });
      }
      const forwardHeaders = { 'X-Data-Proxy-Secret': env.DATA_PROXY_SECRET };
      const authorization = request.headers.get('Authorization');
      const contentType = request.headers.get('Content-Type');
      if (authorization) forwardHeaders.Authorization = authorization;
      if (contentType) forwardHeaders['Content-Type'] = contentType;

      try {
        const dataPath = pathname.slice('/api/data'.length) || '/';
        const upstreamUrl = env.LOCAL_AI_ORIGIN.replace(/\/$/, '') + dataPath + url.search;
        const response = await fetch(upstreamUrl, {
          method: request.method,
          headers: forwardHeaders,
          body,
          signal: AbortSignal.timeout(30_000)
        });
        return new Response(await response.text(), {
          status: response.status,
          headers: noStore({
            ...headers,
            'Content-Type': response.headers.get('Content-Type') || 'application/json; charset=utf-8'
          })
        });
      } catch {
        return Response.json({ error: 'Serwer danych jest tymczasowo niedostępny.' }, { status: 502, headers: noStore(headers) });
      }
    }

    if (typeof env.CHILD_ACCESS_CODE !== 'string' || env.CHILD_ACCESS_CODE.length < 16) {
      return Response.json({ error: 'Child access code must be configured as a random value of at least 16 characters.' }, { status: 503, headers: noStore(headers) });
    }
    const suppliedCode = request.headers.get('X-Child-Code') || '';
    let authorized = equalSecret(suppliedCode, env.CHILD_ACCESS_CODE);
    if (!authorized && suppliedCode && typeof env.DATA_PROXY_SECRET === 'string' && env.DATA_PROXY_SECRET.length >= 32) {
      try {
        const verification = await fetch(env.LOCAL_AI_ORIGIN.replace(/\/$/, '') + '/api/leo-session/verify', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Data-Proxy-Secret': env.DATA_PROXY_SECRET
          },
          body: JSON.stringify({ token: suppliedCode }),
          signal: AbortSignal.timeout(7000)
        });
        const result = await verification.json().catch(() => ({}));
        authorized = verification.ok && result.valid === true && typeof result.childId === 'string';
      } catch {
        return Response.json({ error: 'Не удалось проверить защищённое подключение Лео.' }, { status: 502, headers: noStore(headers) });
      }
    }
    if (!authorized) {
      if (!allowed(ip, AUTH_FAILURE_LIMIT, 'child-auth')) {
        return Response.json({ error: 'Слишком много неудачных попыток. Попробуй позже.' }, { status: 429, headers: noStore(headers) });
      }
      return Response.json({ error: 'Подключение Лео истекло. Войдите в аккаунт родителя ещё раз.' }, { status: 401, headers: noStore(headers) });
    }
    if (!allowed(ip)) {
      return Response.json({ error: 'Лео предлагает сделать небольшую паузу.' }, { status: 429, headers });
    }

    if (pathname === '/api/connect') {
      try {
        const healthResponse = await fetch(env.LOCAL_AI_ORIGIN.replace(/\/$/, '') + '/health', {
          method: 'GET',
          headers: { 'X-Worker-Secret': env.LOCAL_AI_SECRET },
          signal: AbortSignal.timeout(7000)
        });
        const health = await healthResponse.json().catch(() => ({}));
        if (!healthResponse.ok || health.ok !== true || !health.modelConfigured || !health.modelAvailable || !health.ollamaAvailable) {
          return Response.json({ error: 'Сервер Лео доступен не полностью. Проверь модель и локальный AI-сервер.' }, { status: 503, headers: noStore(headers) });
        }
        return Response.json({ connected: true }, { status: 200, headers: noStore(headers) });
      } catch {
        return Response.json({ error: 'Не удалось связаться с локальным сервером Лео.' }, { status: 502, headers: noStore(headers) });
      }
    }

    const body = await request.arrayBuffer();
    if (body.byteLength > MAX_BODY_BYTES) {
      return Response.json({ error: 'Сообщение слишком большое.' }, { status: 413, headers });
    }

    let payload;
    try {
      payload = JSON.parse(new TextDecoder().decode(body));
    } catch {
      return Response.json({ error: 'Некорректный запрос.' }, { status: 400, headers });
    }

    const upstream = env.LOCAL_AI_ORIGIN.replace(/\/$/, '') + '/api/tutor';
    let response;
    try {
      response = await fetch(upstream, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Worker-Secret': env.LOCAL_AI_SECRET,
          'X-Child-Code': env.CHILD_ACCESS_CODE
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(190_000)
      });
    } catch {
      return Response.json({ error: 'Локальный учитель временно недоступен.' }, { status: 502, headers });
    }

    return new Response(await response.text(), {
      status: response.status,
      headers: noStore({
        ...headers,
        'Content-Type': response.headers.get('Content-Type') || 'application/json'
      })
    });
  }
};
