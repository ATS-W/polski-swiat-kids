// Shared, language-aware speech helpers for Leo and learning activities.
// Keep letters and whole words intact: automatic syllable splitting can misrepresent
// Polish digraphs and nasal vowels. The browser's native voice handles phonemes.

export function chooseSpeechVoice(voices, language) {
  const target = String(language || '').toLowerCase();
  if (!target || !Array.isArray(voices)) return null;
  const exact = voices.filter(voice => String(voice.lang || '').toLowerCase() === target);
  if (exact.length) return exact.find(voice => voice.localService) || exact.find(voice => voice.default) || exact[0];
  const prefix = target.split('-')[0];
  const sameLanguage = voices.filter(voice => String(voice.lang || '').toLowerCase().split('-')[0] === prefix);
  if (!sameLanguage.length) return null;
  return sameLanguage.find(voice => voice.localService) || sameLanguage.find(voice => voice.default) || sameLanguage[0];
}

export function speechRate(language, mode = 'sentence') {
  const prefix = String(language || '').toLowerCase().split('-')[0];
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
  utterance.voice = voice;
  utterance.rate = speechRate(language, mode);
  utterance.pitch = 1;
  utterance.volume = 1;
  return utterance;
}
