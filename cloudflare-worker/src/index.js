const GITHUB_PAGES_ORIGIN = 'https://ats-w.github.io';
const MAX_BODY_BYTES = 10_000;
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 12;
const buckets = new Map();

function isAllowedOrigin(origin) {
  if (origin === GITHUB_PAGES_ORIGIN) return true;
  // Cloudflare Quick Tunnels use a single hostname directly under trycloudflare.com.
  // CORS is not authentication: POST requests still require the family access code
  // and the Worker-to-local-AI secret.
  return /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/i.test(origin);
}

function cors(origin) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Child-Code',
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

function allowed(ip) {
  const now = Date.now();
  let item = buckets.get(ip);
  if (!item || now - item.start >= RATE_WINDOW_MS) item = { start: now, count: 0 };
  item.count++;
  buckets.set(ip, item);
  if (buckets.size > 2000) {
    for (const [key, value] of buckets) {
      if (now - value.start >= RATE_WINDOW_MS) buckets.delete(key);
    }
  }
  return item.count <= RATE_LIMIT;
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    if (!isAllowedOrigin(origin)) {
      return new Response('Forbidden', { status: 403 });
    }

    const headers = cors(origin);
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers });
    }

    const pathname = new URL(request.url).pathname;
    if (request.method !== 'POST' || !['/api/tutor', '/api/connect'].includes(pathname)) {
      return Response.json({ error: 'Not found' }, { status: 404, headers });
    }

    if (!env.CHILD_ACCESS_CODE || !env.LOCAL_AI_SECRET || !env.LOCAL_AI_ORIGIN) {
      return Response.json({ error: 'AI gateway is not configured' }, { status: 503, headers });
    }

    if (!equalSecret(request.headers.get('X-Child-Code'), env.CHILD_ACCESS_CODE)) {
      return Response.json({ error: 'Код доступа не подходит. Попроси родителя проверить его.' }, { status: 401, headers });
    }

    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    if (!allowed(ip)) {
      return Response.json({ error: 'Лео предлагает сделать небольшую паузу.' }, { status: 429, headers });
    }

    if (pathname === '/api/connect') {
      try {
        const healthResponse = await fetch(env.LOCAL_AI_ORIGIN.replace(/\\/$/, '') + '/health', {
          method: 'GET',
          signal: AbortSignal.timeout(7000)
        });
        const health = await healthResponse.json().catch(() => ({}));
        if (!healthResponse.ok || health.ok !== true || !health.modelConfigured || !health.ollamaAvailable) {
          return Response.json({ error: 'Сервер Лео доступен не полностью. Проверь модель и локальный AI-сервер.' }, { status: 503, headers: { ...headers, 'Cache-Control': 'no-store' } });
        }
        return Response.json({ connected: true }, { status: 200, headers: { ...headers, 'Cache-Control': 'no-store' } });
      } catch {
        return Response.json({ error: 'Не удалось связаться с локальным сервером Лео.' }, { status: 502, headers: { ...headers, 'Cache-Control': 'no-store' } });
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
          'X-Worker-Secret': env.LOCAL_AI_SECRET
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(190_000)
      });
    } catch {
      return Response.json({ error: 'Локальный учитель временно недоступен.' }, { status: 502, headers });
    }

    return new Response(await response.text(), {
      status: response.status,
      headers: {
        ...headers,
        'Content-Type': response.headers.get('Content-Type') || 'application/json',
        'Cache-Control': 'no-store'
      }
    });
  }
};
