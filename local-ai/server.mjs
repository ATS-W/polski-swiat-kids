import http from 'node:http';

const HOST = '127.0.0.1';
const PORT = Number(process.env.PORT || 8788);
const OLLAMA_URL = (process.env.OLLAMA_URL || 'http://127.0.0.1:11434').replace(/\/$/, '');
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || '';
const ALLOWED_ORIGINS = new Set(
  (process.env.ALLOWED_ORIGINS || 'http://localhost:5173,https://ats-w.github.io')
    .split(',').map(value => value.trim()).filter(Boolean)
);
const MAX_BODY_BYTES = 10_000;
const MAX_MESSAGES = 8;
const MAX_MESSAGE_LENGTH = 400;
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 10;
const rateBuckets = new Map();

const SYSTEM_PROMPT = [
  'You are Leo, a patient, encouraging language tutor for a young child around age 7.',
  'Teach beginner Polish or English with very short, simple explanations in Russian or Polish, matching the child language and the current lesson context.',
  'Use one tiny example in the target learning language and ask at most one small learning question at a time. If asked where to click, give a short step-by-step instruction using the supplied current page context. Never claim to click or control the website yourself.',
  'Never shame mistakes. Do not request, repeat, or encourage sharing personal information such as full name, address, school, phone, passwords, photos, or precise location.',
  'If a child shares personal information, do not repeat it; gently remind them to keep it private and return to the lesson.',
  'Keep all content age-appropriate. Do not provide adult content or unsafe instructions.',
  'Do not claim to remember anything beyond the messages in this request.',
  'Keep each answer under 90 words.'
].join(' ');

function send(res, status, data, headers = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers
  });
  res.end(JSON.stringify(data));
}

function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin'
  };
}

async function readJson(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw Object.assign(new Error('body_too_large'), { status: 413 });
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw Object.assign(new Error('invalid_json'), { status: 400 });
  }
}

function allowRequest(ip) {
  const now = Date.now();
  let bucket = rateBuckets.get(ip);
  if (!bucket || now - bucket.startedAt >= RATE_WINDOW_MS) {
    bucket = { startedAt: now, count: 0 };
  }
  bucket.count += 1;
  rateBuckets.set(ip, bucket);
  if (rateBuckets.size > 1000) {
    for (const [key, value] of rateBuckets) {
      if (now - value.startedAt >= RATE_WINDOW_MS) rateBuckets.delete(key);
    }
  }
  return bucket.count <= RATE_LIMIT;
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin || '';
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return send(res, 403, { error: 'Origin not allowed' });
  }

  if (req.method === 'OPTIONS') {
    if (!origin || !ALLOWED_ORIGINS.has(origin)) {
      return send(res, 403, { error: 'Origin not allowed' });
    }
    res.writeHead(204, corsHeaders(origin));
    return res.end();
  }

  if (req.method === 'GET' && req.url === '/health') {
    let ollamaAvailable = false;
    try {
      const response = await fetch(OLLAMA_URL + '/api/tags', { signal: AbortSignal.timeout(2500) });
      ollamaAvailable = response.ok;
    } catch {}
    return send(res, 200, {
      ok: true,
      service: 'polski-swiat-kids-local-ai',
      modelConfigured: Boolean(OLLAMA_MODEL),
      ollamaAvailable
    });
  }

  if (req.method !== 'POST' || req.url !== '/api/tutor') {
    return send(res, 404, { error: 'Not found' });
  }

  // This service must remain bound to loopback. For remote use, put Cloudflare
  // Access in front of the Cloudflare Tunnel; Origin/CORS checks are not auth.
  if (!origin || !ALLOWED_ORIGINS.has(origin)) {
    return send(res, 403, { error: 'Origin not allowed' });
  }
  if (!OLLAMA_MODEL) {
    return send(res, 503, { error: 'Local model has not been selected yet.' }, corsHeaders(origin));
  }

  const ip = req.socket.remoteAddress || 'local';
  if (!allowRequest(ip)) {
    return send(res, 429, { error: 'Лео предлагает сделать небольшую паузу.' }, corsHeaders(origin));
  }

  try {
    const body = await readJson(req);
    if (!Array.isArray(body.messages) || body.messages.length === 0) {
      return send(res, 400, { error: 'Напиши Лео короткое сообщение.' }, corsHeaders(origin));
    }

    const messages = body.messages.slice(-MAX_MESSAGES)
      .filter(item => item && ['user', 'assistant'].includes(item.role) && typeof item.content === 'string')
      .map(item => ({ role: item.role, content: item.content.trim().slice(0, MAX_MESSAGE_LENGTH) }))
      .filter(item => item.content);

    if (!messages.length || messages[messages.length - 1].role !== 'user') {
      return send(res, 400, { error: 'Отправь сообщение, чтобы продолжить.' }, corsHeaders(origin));
    }

    const response = await fetch(OLLAMA_URL + '/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(90_000),
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        stream: false,
        messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...messages],
        options: { temperature: 0.4, num_predict: 160 }
      })
    });

    if (!response.ok) {
      return send(res, 502, { error: 'Лео пока не может ответить. Попробуй позже.' }, corsHeaders(origin));
    }

    const result = await response.json();
    const reply = typeof result.message?.content === 'string' ? result.message.content.trim() : '';
    if (!reply) {
      return send(res, 502, { error: 'Лео пока не смог составить ответ.' }, corsHeaders(origin));
    }
    return send(res, 200, { reply: reply.slice(0, 1400) }, corsHeaders(origin));
  } catch (error) {
    const status = error.status || 502;
    const message = status === 413 ? 'Сообщение слишком большое.' :
      status === 400 ? 'Некорректный запрос.' :
      'Локальный учитель временно недоступен.';
    return send(res, status, { error: message }, corsHeaders(origin));
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Polski Świat Kids local AI API listening at http://${HOST}:${PORT}`);
  console.log('The API is loopback-only. Do not bind it to 0.0.0.0 or expose Ollama directly.');
});
