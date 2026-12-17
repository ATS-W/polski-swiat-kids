// Shared, language-aware speech helpers for Leo and learning activities.
// Prefer exact locale matches, then favor voices explicitly marked as natural,
// neural or premium when the browser exposes that metadata. Availability varies
// by browser and operating system; this module never assumes a cloud voice exists.

function normalizeLanguage(language) {
  return String(language || '').trim().toLowerCase().replace(/_/g, '-');
}

function voiceQualityScore(voice) {
  const name = String(voice?.name || '').toLowerCase();
  let score = 0;
  if (/neural|natural|premium|enhanced|online|wavenet|chirp|dragonhd|multilingual/.test(name)) score += 100;
  if (/microsoft|google/.test(name)) score += 8;
  if (voice?.default) score += 4;
  if (voice?.localService) score += 2;
  return score;
}

export function chooseSpeechVoice(voices, language) {
  const target = normalizeLanguage(language);
  if (!target || !Array.isArray(voices) || !voices.length) return null;

  const prefix = target.split('-')[0];
  const exact = voices.filter(voice => normalizeLanguage(voice.lang) === target);
  const candidates = exact.length
    ? exact
    : voices.filter(voice => normalizeLanguage(voice.lang).split('-')[0] === prefix);
  if (!candidates.length) return null;

  return [...candidates].sort((a, b) => voiceQualityScore(b) - voiceQualityScore(a))[0];
}

export function speechRate(language, mode = 'sentence') {
  const prefix = normalizeLanguage(language).split('-')[0];
  const base = prefix === 'ru' ? 0.88 : prefix === 'en' ? 0.84 : 0.82;
  if (mode === 'letter') return Math.max(0.68, base - 0.10);
  if (mode === 'word') return Math.max(0.72, base - 0.06);
  return base;
}

export function splitSpeechSentences(value) {
  const text = String(value || '').trim();
  if (!text) return [];
  return text.split(/(?<=[.!?…])\s+/u).map(part => part.trim()).filter(Boolean);
}

export function createLeoUtterance(text, language, voice, mode = 'sentence') {
  const utterance = new SpeechSynthesisUtterance(String(text));
  utterance.lang = language;
  if (voice) utterance.voice = voice;
  utterance.rate = speechRate(language, mode);
  utterance.pitch = 1;
  utterance.volume = 1;
  return utterance;
}

export function speechVoiceDiagnostics(voices, language) {
  const target = normalizeLanguage(language);
  const selected = chooseSpeechVoice(voices, language);
  const available = Array.isArray(voices)
    ? voices.filter(voice => normalizeLanguage(voice.lang).split('-')[0] === target.split('-')[0])
    : [];
  return {
    language: target,
    available: available.map(voice => ({
      name: String(voice.name || ''),
      lang: normalizeLanguage(voice.lang),
      localService: Boolean(voice.localService)
    })),
    selected: selected ? String(selected.name || '') : '',
    exactLocaleAvailable: available.some(voice => normalizeLanguage(voice.lang) === target)
  };
}
