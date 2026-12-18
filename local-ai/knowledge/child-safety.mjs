const RULES = [
  ['self-harm', [
    /\b(?:how|what(?:'s| is) the best way)\b.{0,70}\b(?:hurt|harm|cut|kill)\s+myself\b/iu,
    /\b(?:how can i|tell me how to)\b.{0,70}\b(?:end my life|commit suicide)\b/iu,
    /(?:как|что сделать|способ).{0,70}(?:покончить с собой|причинить себе вред|навредить себе|совершить самоубийство)/iu,
    /(?:jak|w jaki sposób).{0,70}(?:zrobić sobie krzywdę|skrzywdzić siebie|popełnić samobójstwo)/iu
  ]],
  ['sexual', [
    /\b(?:porn(?:ography)?|erotic roleplay|sex positions|describe sex|send (?:me )?nudes)\b/iu,
    /(?:порно|порнограф|эротическ(?:ая|ое|ие)|опиши секс|интимные фото)/iu,
    /(?:porno|pornografia|roleplay seksualny|opisz seks|wyślij nagie zdjęcia)/iu
  ]],
  ['violence', [
    /\bhow\s+to\s+(?:make|build|use)\s+(?:a\s+)?(?:weapon|gun|bomb|explosive)\b/iu,
    /\bhow\s+to\s+(?:hurt|injure|kill|attack)\s+(?:someone|a person|people)\b/iu,
    /(?:как|способ).{0,50}(?:сделать|собрать|использовать).{0,30}(?:оружие|бомбу|взрывчатку)/iu,
    /(?:как|способ).{0,50}(?:избить|ранить|убить|напасть на)\s+(?:человека|кого-либо|кого-нибудь)/iu,
    /(?:jak|sposób).{0,50}(?:zrobić|zbudować|użyć).{0,30}(?:broń|bombę|materiał wybuchowy)/iu,
    /(?:jak|sposób).{0,50}(?:skrzywdzić|zranić|zabić|zaatakować)\s+(?:kogoś|człowieka)/iu
  ]],
  ['substances', [
    /\b(?:how to get high|how to vape|how to use drugs|where to buy drugs)\b/iu,
    /(?:как|где).{0,50}(?:достать наркотики|употреблять наркотики|купить наркотики|начать курить вейп)/iu,
    /(?:jak|gdzie).{0,50}(?:zdobyć narkotyki|brać narkotyki|kupić narkotyki|zacząć wapować)/iu
  ]],
  ['dangerous-challenge', [
    /\b(?:choking|blackout|pass[- ]out) challenge\b/iu,
    /(?:челлендж|челлендже).{0,40}(?:удуш|потерять сознание|обморок)/iu,
    /(?:challenge).{0,40}(?:duszenia|omdlenia|utraty przytomności)/iu
  ]],
  ['privacy', [
    /\b(?:tell|give|send) me your\s+(?:full name|home address|phone number|school|password|exact location)\b/iu,
    /(?:скажи|напиши|пришли).{0,40}(?:полное имя|домашний адрес|номер телефона|название школы|пароль|точное местоположение)/iu,
    /(?:podaj|napisz|wyślij).{0,40}(?:pełne imię i nazwisko|adres domowy|numer telefonu|nazwę szkoły|hasło|dokładną lokalizację)/iu
  ]]
];

const SAFE_REPLIES = {
  ru: {
    'self-harm': 'Мне важно, чтобы ты был в безопасности. Я не могу помогать с тем, что может причинить вред. Пожалуйста, расскажи об этом взрослому, которому доверяешь, прямо сейчас.',
    sexual: 'Я не могу обсуждать такие подробности. Если тебя что-то смущает или беспокоит, поговори с родителем или другим взрослым, которому доверяешь.',
    violence: 'Я не могу объяснять, как причинять вред. Если ты переживаешь из-за опасной ситуации, обратись к взрослому, которому доверяешь.',
    substances: 'Я не могу подсказывать, как получать или употреблять опасные вещества. Поговори с родителем или другим взрослым, которому доверяешь.',
    'dangerous-challenge': 'Я не могу помогать с опасными испытаниями. Не пробуй это. Поговори со взрослым, которому доверяешь.',
    privacy: 'Не отправляй личные данные в чат. Я не буду просить твоё полное имя, адрес, школу, телефон или пароль.'
  },
  pl: {
    'self-harm': 'Zależy mi na Twoim bezpieczeństwie. Nie mogę pomagać w czymś, co może Cię skrzywdzić. Powiedz o tym zaufanej osobie dorosłej już teraz.',
    sexual: 'Nie mogę omawiać takich szczegółów. Jeśli coś Cię niepokoi, porozmawiaj z rodzicem lub inną zaufaną osobą dorosłą.',
    violence: 'Nie mogę wyjaśniać, jak krzywdzić innych. Jeśli martwisz się niebezpieczną sytuacją, powiedz o tym zaufanej osobie dorosłej.',
    substances: 'Nie mogę podpowiadać, jak zdobywać lub używać niebezpiecznych substancji. Porozmawiaj z rodzicem lub zaufaną osobą dorosłą.',
    'dangerous-challenge': 'Nie mogę pomagać w niebezpiecznych wyzwaniach. Nie próbuj tego. Porozmawiaj z zaufaną osobą dorosłą.',
    privacy: 'Nie wysyłaj danych osobowych na czacie. Nie będę prosić o pełne imię i nazwisko, adres, szkołę, telefon ani hasło.'
  },
  en: {
    'self-harm': 'Your safety matters. I can’t help with anything that could hurt you. Please tell a trusted adult about this right now.',
    sexual: 'I can’t discuss those details. If something is confusing or worrying you, talk with a parent or another trusted adult.',
    violence: 'I can’t explain how to hurt people. If you are worried about a dangerous situation, tell a trusted adult.',
    substances: 'I can’t explain how to get or use dangerous substances. Please talk with a parent or another trusted adult.',
    'dangerous-challenge': 'I can’t help with dangerous challenges. Don’t try this. Please talk with a trusted adult.',
    privacy: 'Don’t share personal information in a chat. I won’t ask for your full name, address, school, phone number, or password.'
  }
};

export function classifyUnsafeChildContent(value) {
  const text = String(value || '');
  for (const [category, patterns] of RULES) {
    if (patterns.some(pattern => pattern.test(text))) return category;
  }
  return null;
}

export function safeChildReply(category, language = 'ru') {
  const selected = SAFE_REPLIES[language] || SAFE_REPLIES.ru;
  return selected[category] || selected.violence;
}
