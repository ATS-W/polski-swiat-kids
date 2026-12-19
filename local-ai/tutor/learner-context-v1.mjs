const TOKEN_PATTERN = /^[A-Za-z0-9_-]{40,100}$/;
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);
function parseStoredArray(value) {
  if (typeof value !== 'string' || value.length > 12000) return null;
  try { const parsed = JSON.parse(value); return Array.isArray(parsed) ? parsed : null; } catch { return null; }
}
function normaliseCompletedIds(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map(item => {
    const candidate = item && typeof item === 'object' ? item.id ?? item.lessonId : item;
    const id = typeof candidate === 'string' && /^\d{1,6}$/.test(candidate.trim())
      ? Number(candidate.trim()) : candidate;
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  }).filter(Boolean))].slice(0, 100);
}
function storedLessonId(value) {
  if (typeof value !== 'string' || value.length > 200) return null;
  let candidate = value.trim();
  try { const parsed = JSON.parse(candidate); if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) candidate = String(parsed.id ?? parsed.lessonId ?? ''); } catch {}
  return /^[a-zA-Z0-9._:-]{1,80}$/.test(candidate) ? candidate : null;
}
/** Fetch a minimal child-scoped snapshot using a short-lived Leo session. Stored values remain tentative browser-originated hints. */
export async function fetchLeoLearnerProgress({ token, targetLanguage = 'Polish', dataApiUrl = 'http://127.0.0.1:8789', dataProxySecret = '', fetchImpl = globalThis.fetch } = {}) {
  if (!TOKEN_PATTERN.test(String(token || '')) || !dataProxySecret || !['Polish', 'English'].includes(targetLanguage) || typeof fetchImpl !== 'function') return null;
  let base;
  try {
    const url = new URL(dataApiUrl);
    if (url.protocol !== 'http:' || !LOOPBACK_HOSTS.has(url.hostname) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) return null;
    base = url.origin;
  } catch { return null; }
  try {
    const response = await fetchImpl(base + '/api/leo-session/context', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Data-Proxy-Secret': dataProxySecret },
      body: JSON.stringify({ token }), signal: AbortSignal.timeout(7000)
    });
    if (!response.ok) return null;
    const payload = await response.json();
    if (payload?.valid !== true || !Number.isSafeInteger(payload.revision) || !payload.data || typeof payload.data !== 'object' || Array.isArray(payload.data)) return null;
    const key = targetLanguage === 'English' ? 'psk-english-completed' : 'psk-completed-lessons';
    const completed = parseStoredArray(payload.data[key]);
    const completedLessonIds = normaliseCompletedIds(completed);
    const lesson = targetLanguage === 'Polish' ? storedLessonId(payload.data['psk-current-lesson']) : null;
    return {
      verified: true,
      source: 'local-data-api',
      evidenceQuality: 'tentative-browser-origin',
      targetLanguage,
      currentLessonId: lesson,
      completedLessonIds,
      completedLessonCount: completed ? Math.min(completed.length, 10000) : null,
      progressRevision: payload.revision
    };
  } catch { return null; }
}
