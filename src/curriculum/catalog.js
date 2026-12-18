import { validateCurriculum } from './schema.js';

const AUTHORED_PRE_A1 = {
  'pl:01-greetings': {
    vocabulary: [
      { word: 'cześć', meaning: 'привет', imageKey: '👋' },
      { word: 'dzień dobry', meaning: 'добрый день', imageKey: '☀️' },
      { word: 'do widzenia', meaning: 'до свидания', imageKey: '👋' },
      { word: 'pa', meaning: 'пока', imageKey: '👋' }
    ],
    activities: [
      { kind: 'listen-and-select', skills: ['listening', 'reading'], requiresKeyboard: false, contentStatus: 'ready', prompt: 'Posłuchaj i wybierz: cześć.', promptTranslations: { ru: 'Послушай и выбери: «cześć».', pl: 'Posłuchaj i wybierz: „cześć”.' }, stimulus: { audioText: 'cześć', visual: '👋' }, answerKey: 'cześć', feedback: { ru: 'Отлично! Это приветствие.', pl: 'Świetnie! To powitanie.' } },
      { kind: 'picture-choice', skills: ['listening', 'reading'], requiresKeyboard: false, contentStatus: 'ready', prompt: 'Wybierz powitanie.', promptTranslations: { ru: 'Выбери приветствие.', pl: 'Wybierz powitanie.' }, stimulus: { audioText: 'dzień dobry', visual: '☀️' }, answerKey: 'dzień dobry', feedback: { ru: 'Верно! Так говорят при встрече.', pl: 'Dobrze! Tak witamy się na spotkaniu.' } },
      { kind: 'match-pairs', skills: ['reading'], requiresKeyboard: false, contentStatus: 'ready', prompt: 'Połącz słowa z obrazkami.', promptTranslations: { ru: 'Соедини слова с картинками.', pl: 'Połącz słowa z obrazkami.' }, stimulus: { pairs: [{ word: 'cześć', visual: '👋' }, { word: 'dzień dobry', visual: '☀️' }, { word: 'do widzenia', visual: '🚶' }] }, answerKey: [['cześć', '👋'], ['dzień dobry', '☀️'], ['do widzenia', '🚶']], feedback: { ru: 'Хорошо! Ты узнал слова приветствия.', pl: 'Dobrze! Rozpoznajesz powitania.' } }
    ],
    assessment: { passPercent: 80, status: 'ready', items: [{ prompt: 'Wybierz: cześć.', answerKey: 'cześć' }, { prompt: 'Wybierz: do widzenia.', answerKey: 'do widzenia' }] },
    completionCriteria: { minimumAttempts: 1, status: 'ready', passPercent: 80 }
  },
  'pl:02-classroom': {
    vocabulary: [
      { word: 'słuchaj', meaning: 'слушай', imageKey: '👂' },
      { word: 'popatrz', meaning: 'посмотри', imageKey: '👀' },
      { word: 'wybierz', meaning: 'выбери', imageKey: '☝️' },
      { word: 'powtórz', meaning: 'повтори', imageKey: '🔁' },
      { word: 'jeszcze raz', meaning: 'ещё раз', imageKey: '🔁' }
    ],
    activities: [
      { kind: 'listen-and-select', skills: ['listening', 'reading'], requiresKeyboard: false, contentStatus: 'ready', prompt: 'Posłuchaj polecenia: słuchaj.', promptTranslations: { ru: 'Послушай команду: «słuchaj».', pl: 'Posłuchaj polecenia: „słuchaj”.' }, stimulus: { audioText: 'słuchaj', visual: '👂' }, answerKey: 'słuchaj', feedback: { ru: 'Правильно! «Słuchaj» — слушай.', pl: 'Dobrze! „Słuchaj” oznacza słuchanie.' } },
      { kind: 'picture-choice', skills: ['listening', 'reading'], requiresKeyboard: false, contentStatus: 'ready', prompt: 'Wybierz obrazek: popatrz.', promptTranslations: { ru: 'Выбери картинку: «popatrz».', pl: 'Wybierz obrazek: „popatrz”.' }, stimulus: { audioText: 'popatrz', visual: '👀' }, answerKey: '👀', feedback: { ru: 'Верно! «Popatrz» — посмотри.', pl: 'Dobrze! „Popatrz” oznacza patrzenie.' } },
      { kind: 'match-pairs', skills: ['reading'], requiresKeyboard: false, contentStatus: 'ready', prompt: 'Połącz polecenia z obrazkami.', promptTranslations: { ru: 'Соедини команды с картинками.', pl: 'Połącz polecenia z obrazkami.' }, stimulus: { pairs: [{ word: 'słuchaj', visual: '👂' }, { word: 'popatrz', visual: '👀' }, { word: 'powtórz', visual: '🔁' }] }, answerKey: [['słuchaj', '👂'], ['popatrz', '👀'], ['powtórz', '🔁']], feedback: { ru: 'Отлично! Ты понимаешь команды.', pl: 'Świetnie! Rozumiesz polecenia.' } }
    ],
    assessment: { passPercent: 80, status: 'ready', items: [{ prompt: 'Wybierz: słuchaj.', answerKey: 'słuchaj' }, { prompt: 'Wybierz: popatrz.', answerKey: '👀' }] },
    completionCriteria: { minimumAttempts: 1, status: 'ready', passPercent: 80 }
  },
  'pl:03-yes-no': {
    vocabulary: [
      { word: 'tak', meaning: 'да', imageKey: '✅' },
      { word: 'nie', meaning: 'нет', imageKey: '❌' },
      { word: 'proszę', meaning: 'пожалуйста', imageKey: '🙏' },
      { word: 'dziękuję', meaning: 'спасибо', imageKey: '💛' }
    ],
    activities: [
      { kind: 'listen-and-select', skills: ['listening', 'reading'], requiresKeyboard: false, contentStatus: 'ready', prompt: 'Posłuchaj i wybierz: tak.', promptTranslations: { ru: 'Послушай и выбери: «tak».', pl: 'Posłuchaj i wybierz: „tak”.' }, stimulus: { audioText: 'tak', visual: '✅' }, answerKey: 'tak', feedback: { ru: 'Да! «Tak» означает «да».', pl: 'Tak! „Tak” oznacza zgodę.' } },
      { kind: 'picture-choice', skills: ['listening', 'reading'], requiresKeyboard: false, contentStatus: 'ready', prompt: 'Wybierz odpowiedź: nie.', promptTranslations: { ru: 'Выбери ответ: «nie».', pl: 'Wybierz odpowiedź: „nie”.' }, stimulus: { audioText: 'nie', visual: '❌' }, answerKey: '❌', feedback: { ru: 'Верно! «Nie» означает «нет».', pl: 'Dobrze! „Nie” oznacza zaprzeczenie.' } },
      { kind: 'match-pairs', skills: ['reading'], requiresKeyboard: false, contentStatus: 'ready', prompt: 'Połącz słowa z symbolami.', promptTranslations: { ru: 'Соедини слова с символами.', pl: 'Połącz słowa z symbolami.' }, stimulus: { pairs: [{ word: 'tak', visual: '✅' }, { word: 'nie', visual: '❌' }, { word: 'proszę', visual: '🙏' }, { word: 'dziękuję', visual: '💛' }] }, answerKey: [['tak', '✅'], ['nie', '❌'], ['proszę', '🙏'], ['dziękuję', '💛']], feedback: { ru: 'Хорошо! Ты узнал важные слова.', pl: 'Dobrze! Znasz ważne słowa.' } }
    ],
    assessment: { passPercent: 80, status: 'ready', items: [{ prompt: 'Wybierz: tak.', answerKey: 'tak' }, { prompt: 'Wybierz: dziękuję.', answerKey: '💛' }] },
    completionCriteria: { minimumAttempts: 1, status: 'ready', passPercent: 80 }
  },
  'pl:04-name': {
    vocabulary: [
      { word: 'Jak masz na imię?', meaning: 'Как тебя зовут?', imageKey: '💬' },
      { word: 'Mam na imię…', meaning: 'Меня зовут…', imageKey: '🙂' }
    ],
    activities: [
      { kind: 'listen-and-select', skills: ['listening', 'reading'], requiresKeyboard: false, contentStatus: 'ready', prompt: 'Posłuchaj pytania: Jak masz na imię?', promptTranslations: { ru: 'Послушай вопрос: «Jak masz na imię?»', pl: 'Posłuchaj pytania: „Jak masz na imię?”' }, stimulus: { audioText: 'Jak masz na imię?', visual: '💬' }, answerKey: 'Jak masz na imię?', feedback: { ru: 'Отлично! Это вопрос об имени.', pl: 'Świetnie! To pytanie o imię.' } },
      { kind: 'picture-choice', skills: ['listening', 'reading'], requiresKeyboard: false, contentStatus: 'ready', prompt: 'Wybierz odpowiedź: Mam na imię…', promptTranslations: { ru: 'Выбери ответ: «Mam na imię…».', pl: 'Wybierz odpowiedź: „Mam na imię…”' }, stimulus: { audioText: 'Mam na imię…', visual: '🙂' }, answerKey: 'Mam na imię…', feedback: { ru: 'Верно! Так можно начать ответ.', pl: 'Dobrze! Tak możesz zacząć odpowiedź.' } },
      { kind: 'match-pairs', skills: ['reading'], requiresKeyboard: false, contentStatus: 'ready', prompt: 'Połącz pytanie i odpowiedź.', promptTranslations: { ru: 'Соедини вопрос и ответ.', pl: 'Połącz pytanie i odpowiedź.' }, stimulus: { pairs: [{ word: 'Jak masz na imię?', visual: '💬' }, { word: 'Mam na imię…', visual: '🙂' }] }, answerKey: [['Jak masz na imię?', '💬'], ['Mam na imię…', '🙂']], feedback: { ru: 'Хорошо! Ты понимаешь простой диалог.', pl: 'Dobrze! Rozumiesz prosty dialog.' } }
    ],
    assessment: { passPercent: 80, status: 'ready', items: [{ prompt: 'Wybierz pytanie o imię.', answerKey: 'Jak masz na imię?' }, { prompt: 'Wybierz początek odpowiedzi.', answerKey: 'Mam na imię…' }] },
    completionCriteria: { minimumAttempts: 1, status: 'ready', passPercent: 80 }
  },
  'en:01-greetings': {
    vocabulary: [
      { word: 'hello', meaning: 'привет', imageKey: '👋' },
      { word: 'hi', meaning: 'привет', imageKey: '👋' },
      { word: 'goodbye', meaning: 'до свидания', imageKey: '👋' },
      { word: 'bye', meaning: 'пока', imageKey: '👋' }
    ],
    activities: [
      { kind: 'listen-and-select', skills: ['listening', 'reading'], requiresKeyboard: false, contentStatus: 'ready', prompt: 'Listen and choose: hello.', promptTranslations: { ru: 'Послушай и выбери: «hello».', pl: 'Posłuchaj i wybierz: „hello”.' }, stimulus: { audioText: 'hello', visual: '👋' }, answerKey: 'hello', feedback: { ru: 'Отлично! Hello — привет.', pl: 'Świetnie! Hello — cześć.' } },
      { kind: 'picture-choice', skills: ['listening', 'reading'], requiresKeyboard: false, contentStatus: 'ready', prompt: 'Choose the greeting.', promptTranslations: { ru: 'Выбери приветствие.', pl: 'Wybierz powitanie.' }, stimulus: { audioText: 'goodbye', visual: '🚶' }, answerKey: 'goodbye', feedback: { ru: 'Верно! Goodbye говорят при прощании.', pl: 'Dobrze! Goodbye mówimy na pożegnanie.' } },
      { kind: 'match-pairs', skills: ['reading'], requiresKeyboard: false, contentStatus: 'ready', prompt: 'Match the words and pictures.', promptTranslations: { ru: 'Соедини слова с картинками.', pl: 'Połącz słowa z obrazkami.' }, stimulus: { pairs: [{ word: 'hello', visual: '👋' }, { word: 'goodbye', visual: '🚶' }] }, answerKey: [['hello', '👋'], ['goodbye', '🚶']], feedback: { ru: 'Хорошо! Ты различаешь приветствие и прощание.', pl: 'Dobrze! Rozróżniasz powitanie i pożegnanie.' } }
    ],
    assessment: { passPercent: 80, status: 'ready', items: [{ prompt: 'Choose: hello.', answerKey: 'hello' }, { prompt: 'Choose: goodbye.', answerKey: 'goodbye' }] },
    completionCriteria: { minimumAttempts: 1, status: 'ready', passPercent: 80 }
  },
  'en:02-classroom': {
    vocabulary: [
      { word: 'listen', meaning: 'слушай', imageKey: '👂' },
      { word: 'look', meaning: 'посмотри', imageKey: '👀' },
      { word: 'choose', meaning: 'выбери', imageKey: '☝️' },
      { word: 'point', meaning: 'покажи', imageKey: '👉' },
      { word: 'match', meaning: 'соедини', imageKey: '🔗' },
      { word: 'repeat', meaning: 'повтори', imageKey: '🔁' }
    ],
    activities: [
      { kind: 'listen-and-select', skills: ['listening', 'reading'], requiresKeyboard: false, contentStatus: 'ready', prompt: 'Listen: listen.', promptTranslations: { ru: 'Послушай команду: «listen».', pl: 'Posłuchaj polecenia: „listen”.' }, stimulus: { audioText: 'listen', visual: '👂' }, answerKey: 'listen', feedback: { ru: 'Верно! Listen — слушай.', pl: 'Dobrze! Listen — słuchaj.' } },
      { kind: 'picture-choice', skills: ['listening', 'reading'], requiresKeyboard: false, contentStatus: 'ready', prompt: 'Choose the picture for look.', promptTranslations: { ru: 'Выбери картинку для команды «look».', pl: 'Wybierz obrazek do polecenia „look”.' }, stimulus: { audioText: 'look', visual: '👀' }, answerKey: '👀', feedback: { ru: 'Отлично! Look — посмотри.', pl: 'Świetnie! Look — popatrz.' } },
      { kind: 'match-pairs', skills: ['reading'], requiresKeyboard: false, contentStatus: 'ready', prompt: 'Match the classroom commands.', promptTranslations: { ru: 'Соедини команды с картинками.', pl: 'Połącz polecenia z obrazkami.' }, stimulus: { pairs: [{ word: 'listen', visual: '👂' }, { word: 'look', visual: '👀' }, { word: 'repeat', visual: '🔁' }] }, answerKey: [['listen', '👂'], ['look', '👀'], ['repeat', '🔁']], feedback: { ru: 'Хорошо! Ты понимаешь команды.', pl: 'Dobrze! Rozumiesz polecenia.' } }
    ],
    assessment: { passPercent: 80, status: 'ready', items: [{ prompt: 'Choose: listen.', answerKey: 'listen' }, { prompt: 'Choose: repeat.', answerKey: 'repeat' }] },
    completionCriteria: { minimumAttempts: 1, status: 'ready', passPercent: 80 }
  },
  'en:03-social-words': {
    vocabulary: [
      { word: 'yes', meaning: 'да', imageKey: '✅' },
      { word: 'no', meaning: 'нет', imageKey: '❌' },
      { word: 'please', meaning: 'пожалуйста', imageKey: '🙏' },
      { word: 'thank you', meaning: 'спасибо', imageKey: '💛' }
    ],
    activities: [
      { kind: 'listen-and-select', skills: ['listening', 'reading'], requiresKeyboard: false, contentStatus: 'ready', prompt: 'Listen and choose: yes.', promptTranslations: { ru: 'Послушай и выбери: «yes».', pl: 'Posłuchaj i wybierz: „yes”.' }, stimulus: { audioText: 'yes', visual: '✅' }, answerKey: 'yes', feedback: { ru: 'Да! Yes означает «да».', pl: 'Tak! Yes oznacza „tak”.' } },
      { kind: 'picture-choice', skills: ['listening', 'reading'], requiresKeyboard: false, contentStatus: 'ready', prompt: 'Choose the polite word: please.', promptTranslations: { ru: 'Выбери вежливое слово: «please».', pl: 'Wybierz grzeczne słowo: „please”.' }, stimulus: { audioText: 'please', visual: '🙏' }, answerKey: '🙏', feedback: { ru: 'Верно! Please — пожалуйста.', pl: 'Dobrze! Please — proszę.' } },
      { kind: 'match-pairs', skills: ['reading'], requiresKeyboard: false, contentStatus: 'ready', prompt: 'Match the words and symbols.', promptTranslations: { ru: 'Соедини слова с символами.', pl: 'Połącz słowa z symbolami.' }, stimulus: { pairs: [{ word: 'yes', visual: '✅' }, { word: 'no', visual: '❌' }, { word: 'please', visual: '🙏' }, { word: 'thank you', visual: '💛' }] }, answerKey: [['yes', '✅'], ['no', '❌'], ['please', '🙏'], ['thank you', '💛']], feedback: { ru: 'Отлично! Ты узнал важные слова.', pl: 'Świetnie! Znasz ważne słowa.' } }
    ],
    assessment: { passPercent: 80, status: 'ready', items: [{ prompt: 'Choose: yes.', answerKey: 'yes' }, { prompt: 'Choose: thank you.', answerKey: 'thank you' }] },
    completionCriteria: { minimumAttempts: 1, status: 'ready', passPercent: 80 }
  },
  'en:04-first-chunks': {
    vocabulary: [
      { word: 'I am…', meaning: 'Я…', imageKey: '🙂' },
      { word: 'My name is…', meaning: 'Меня зовут…', imageKey: '💬' },
      { word: 'This is…', meaning: 'Это…', imageKey: '👉' }
    ],
    activities: [
      { kind: 'listen-and-select', skills: ['listening', 'reading'], requiresKeyboard: false, contentStatus: 'ready', prompt: 'Listen: My name is…', promptTranslations: { ru: 'Послушай: «My name is…».', pl: 'Posłuchaj: „My name is…”' }, stimulus: { audioText: 'My name is…', visual: '💬' }, answerKey: 'My name is…', feedback: { ru: 'Отлично! Так можно назвать своё имя.', pl: 'Świetnie! Tak możesz powiedzieć, jak masz na imię.' } },
      { kind: 'picture-choice', skills: ['listening', 'reading'], requiresKeyboard: false, contentStatus: 'ready', prompt: 'Choose the phrase for introducing yourself.', promptTranslations: { ru: 'Выбери фразу, чтобы представиться.', pl: 'Wybierz zwrot do przedstawienia się.' }, stimulus: { audioText: 'I am…', visual: '🙂' }, answerKey: 'I am…', feedback: { ru: 'Верно! I am… — «Я…».', pl: 'Dobrze! I am… — „Ja jestem…”' } },
      { kind: 'match-pairs', skills: ['reading'], requiresKeyboard: false, contentStatus: 'ready', prompt: 'Match the phrases and pictures.', promptTranslations: { ru: 'Соедини фразы с картинками.', pl: 'Połącz zwroty z obrazkami.' }, stimulus: { pairs: [{ word: 'I am…', visual: '🙂' }, { word: 'My name is…', visual: '💬' }, { word: 'This is…', visual: '👉' }] }, answerKey: [['I am…', '🙂'], ['My name is…', '💬'], ['This is…', '👉']], feedback: { ru: 'Хорошо! Ты узнал первые фразы.', pl: 'Dobrze! Znasz pierwsze zwroty.' } }
    ],
    assessment: { passPercent: 80, status: 'ready', items: [{ prompt: 'Choose: My name is…', answerKey: 'My name is…' }, { prompt: 'Choose: This is…', answerKey: 'This is…' }] },
    completionCriteria: { minimumAttempts: 1, status: 'ready', passPercent: 80 }
  }
};

const makeLessons = (language, level, moduleId, rows, startOrder = 1) => rows.map(([slug, title, objective], index) => {
  const preA1 = level === 'pre-a1';
  const authored = AUTHORED_PRE_A1[language + ':' + slug] || null;
  const skills = preA1
    ? ['listening', 'reading']
    : ['listening', 'speaking', 'reading', 'writing'];
  const activityKinds = preA1
    ? ['listen-and-select', 'picture-choice', 'match-pairs']
    : ['listen-and-select', 'picture-choice', 'sentence-build', 'supported-writing'];
  return {
    publicationStatus: authored ? 'ready' : 'draft',
    id: language + '-' + (preA1 ? 'pa' : level) + '-' + slug,
    language,
    cefrLevel: level,
    moduleId,
    order: startOrder + index,
    title,
    objectives: [objective],
    vocabulary: authored?.vocabulary || [],
    grammar: authored?.grammar || [],
    skills,
    activities: authored?.activities || activityKinds.map(kind => ({
      kind,
      skills: kind === 'supported-writing' ? ['writing'] : kind === 'sentence-build' ? ['reading', 'writing'] : ['listening', 'reading'],
      requiresKeyboard: false,
      contentStatus: 'lesson-content-to-author'
    })),
    assessment: authored?.assessment || { passPercent: 80, status: 'assessment-to-author' },
    completionCriteria: authored?.completionCriteria || { minimumAttempts: 1, status: 'criteria-to-calibrate' },
    reviewLinks: []
  };
});

export const POLISH_PRE_A1 = [
  ...makeLessons('pl', 'pre-a1', 'pl-pa-01', [
    ['01-greetings','Powitania','Rozpoznaje i stosuje podstawowe powitania.'],
    ['02-classroom','Polecenia','Rozumie proste polecenia nauczyciela.'],
    ['03-yes-no','Tak i nie','Rozpoznaje podstawowe odpowiedzi i zwroty grzecznościowe.'],
    ['04-name','Jak masz na imię?','Odpowiada na pytanie o imię według wzoru.']
  ]),
  ...makeLessons('pl', 'pre-a1', 'pl-pa-02', [
    ['05-vowels','Samogłoski','Rozpoznaje podstawowe polskie samogłoski.'],
    ['06-consonants-1','Spółgłoski','Rozpoznaje wybrane polskie spółgłoski.'],
    ['07-diacritics-1','Ą, Ć, Ę, Ł','Odróżnia wizualnie litery Ą, Ć, Ę i Ł.'],
    ['08-diacritics-2','Ń, Ó, Ś, Ź, Ż','Odróżnia wizualnie pozostałe polskie litery ze znakami.'],
    ['09-case-forms','Wielkie i małe litery','Dopasowuje wielkie i małe litery.'],
    ['10-letter-sound-review','Litery i dźwięki','Wybiera poznaną literę po usłyszeniu modelu.']
  ]),
  ...makeLessons('pl', 'pre-a1', 'pl-pa-03', [
    ['11-sz-cz','SZ i CZ','Rozpoznaje SZ i CZ w poznanych słowach.'],
    ['12-rz-ch','RZ i CH','Rozpoznaje graficzne połączenia RZ i CH.'],
    ['13-digraphs','Dwuznaki i trójznaki','Rozpoznaje wybrane połączenia liter.'],
    ['14-syllable-building','Budujemy sylaby','Łączy poznane sylaby za pomocą kart.'],
    ['15-first-words','Pierwsze wyrazy','Składa i rozpoznaje proste poznane wyrazy.']
  ]),
  ...makeLessons('pl', 'pre-a1', 'pl-pa-04', [
    ['16-colours-shapes','Kolory i kształty','Rozpoznaje podstawowe kolory i kształty.'],
    ['17-numbers','Liczby 1–10','Rozpoznaje liczby i liczy przedmioty.'],
    ['18-animals','Zwierzęta','Rozpoznaje nazwy poznanych zwierząt.'],
    ['19-family','Rodzina','Rozpoznaje podstawowe nazwy członków rodziny.'],
    ['20-prea1-review','Powtórka Pre-A1','Łączy poznane litery, słowa i zwroty.']
  ])
];

export const POLISH_A1 = [
  ...makeLessons('pl', 'a1', 'pl-a1-01', [
    ['01-introductions','Przedstawiam się','Przedstawia się i wita w prostej rozmowie.'],
    ['02-age-numbers','Ile masz lat?','Podaje wiek i rozumie proste liczby.'],
    ['03-origin-languages','Skąd jesteś?','Mówi skąd pochodzi i jakim językiem mówi.'],
    ['04-profile-dialogue','Mój profil','Wymienia podstawowe informacje o sobie.']
  ]),
  ...makeLessons('pl', 'a1', 'pl-a1-02', [
    ['05-family','Moja rodzina','Nazywa członków rodziny.'],
    ['06-describe-people','Opisujemy osoby','Opisuje osoby za pomocą prostych przymiotników.'],
    ['07-home-rooms','Mój dom','Nazywa pokoje i podstawowe wyposażenie.'],
    ['08-location','Gdzie to jest?','Określa położenie przedmiotów.']
  ]),
  ...makeLessons('pl', 'a1', 'pl-a1-03', [
    ['09-daily-routine','Mój dzień','Opowiada o prostych czynnościach dnia codziennego.'],
    ['10-likes','Co lubisz?','Mówi o swoich upodobaniach.'],
    ['11-food','Jedzenie i napoje','Nazywa jedzenie i składa proste zamówienia.'],
    ['12-shopping','W sklepie','Pyta o cenę i używa prostych zwrotów zakupowych.']
  ]),
  ...makeLessons('pl', 'a1', 'pl-a1-04', [
    ['13-school','W szkole','Nazywa przedmioty i miejsca w szkole.'],
    ['14-instructions','Polecenia','Rozumie i stosuje proste polecenia.'],
    ['15-clothes-colours','Ubrania i kolory','Opisuje ubrania za pomocą prostych określeń.'],
    ['16-weather-seasons','Pogoda i pory roku','Opisuje prostą pogodę i pory roku.']
  ]),
  ...makeLessons('pl', 'a1', 'pl-a1-05', [
    ['17-hobbies','Moje hobby','Mówi o zainteresowaniach.'],
    ['18-sport-abilities','Sport i umiejętności','Mówi, co potrafi robić.'],
    ['19-town-places','Moje miasto','Nazywa podstawowe miejsca w mieście.'],
    ['20-directions','Jak dojść?','Rozumie proste wskazówki dotyczące drogi.']
  ]),
  ...makeLessons('pl', 'a1', 'pl-a1-06', [
    ['21-time-calendar','Czas i kalendarz','Rozumie podstawowe określenia czasu.'],
    ['22-dialogues','Rozmawiamy','Prowadzi krótkie rozmowy na znane tematy.'],
    ['23-short-description','Mój krótki opis','Tworzy krótki opis z pomocą wzoru.'],
    ['24-level-check','Sprawdzenie A1','Pokazuje umiejętności w czterech obszarach.']
  ])
];

export const ENGLISH_PRE_A1 = [
  ...makeLessons('en', 'pre-a1', 'en-pa-01', [
    ['01-greetings','Hello!','Recognises and responds to basic greetings.'],
    ['02-classroom','Classroom words','Understands simple classroom instructions.'],
    ['03-social-words','Please and thank you','Recognises basic social words.'],
    ['04-first-chunks','My first sentences','Uses rehearsed personal language chunks.']
  ]),
  ...makeLessons('en', 'pre-a1', 'en-pa-02', [
    ['05-letters-a-e','Letters A–E','Recognises letters A to E.'],
    ['06-letters-f-j','Letters F–J','Recognises letters F to J.'],
    ['07-letters-k-o','Letters K–O','Recognises letters K to O.'],
    ['08-letters-p-t','Letters P–T','Recognises letters P to T.'],
    ['09-letters-u-z','Letters U–Z','Recognises letters U to Z.'],
    ['10-letter-forms','Big and small letters','Matches uppercase and lowercase letters.']
  ]),
  ...makeLessons('en', 'pre-a1', 'en-pa-03', [
    ['11-short-vowels','Short vowel sounds','Recognises selected short vowel sounds.'],
    ['12-consonant-sounds','Consonant sounds','Recognises selected consonant sounds.'],
    ['13-cvc-blending','Blend simple words','Blends a small set of taught CVC words.'],
    ['14-common-digraphs','Common letter teams','Recognises sh, ch, th and ck in taught words.'],
    ['15-first-reading','My first reading','Reads a small controlled set of taught words.']
  ]),
  ...makeLessons('en', 'pre-a1', 'en-pa-04', [
    ['16-colours','Colours','Recognises basic colours.'],
    ['17-numbers','Numbers 1–10','Recognises numbers and counts objects.'],
    ['18-animals','Animals','Recognises common animal words.'],
    ['19-family','My family','Recognises basic family words.'],
    ['20-prea1-review','Pre-A1 review','Combines taught letters, sounds, words and phrases.']
  ])
];

export const ENGLISH_A1 = [
  ...makeLessons('en', 'a1', 'en-a1-01', [
    ['01-introductions','My name is…','Introduces themselves using simple phrases.'],
    ['02-age-numbers','How old are you?','Asks and answers about age.'],
    ['03-origin','Where are you from?','Gives basic information about where they are from.'],
    ['04-personal-profile','All about me','Gives a short supported personal introduction.']
  ]),
  ...makeLessons('en', 'a1', 'en-a1-02', [
    ['05-family','My family','Names family members and describes relationships.'],
    ['06-describing-people','Describing people','Uses simple adjectives to describe people.'],
    ['07-home','My home','Names rooms and common furniture.'],
    ['08-where-things-are','Where is it?','Describes where familiar objects are.']
  ]),
  ...makeLessons('en', 'a1', 'en-a1-03', [
    ['09-daily-routines','My daily routine','Describes simple everyday routines.'],
    ['10-likes','What do you like?','Expresses likes and dislikes.'],
    ['11-food','Food and drinks','Names familiar food and drinks.'],
    ['12-shopping','At the shop','Uses simple shopping questions and requests.']
  ]),
  ...makeLessons('en', 'a1', 'en-a1-04', [
    ['13-school','At school','Names common school objects and subjects.'],
    ['14-instructions-abilities','Instructions and abilities','Understands instructions and says what they can do.'],
    ['15-clothes','Clothes','Describes familiar clothes and colours.'],
    ['16-weather-time','Weather and time','Describes simple weather and familiar time expressions.']
  ]),
  ...makeLessons('en', 'a1', 'en-a1-05', [
    ['17-hobbies','My hobbies','Talks about simple hobbies.'],
    ['18-sports-abilities','Sports and abilities','Says what they can and cannot do.'],
    ['19-town-places','My town','Names common places in town.'],
    ['20-directions','Directions','Understands and gives simple directions.']
  ]),
  ...makeLessons('en', 'a1', 'en-a1-06', [
    ['21-now-actions','What is happening now?','Describes familiar actions happening now.'],
    ['22-dialogues','Let us talk','Takes part in short familiar dialogues.'],
    ['23-short-description','My short description','Writes a short supported description.'],
    ['24-level-check','A1 level check','Shows evidence across four language skills.']
  ])
];

export const ALL_FOUNDATION_CURRICULA = [
  ...POLISH_PRE_A1, ...POLISH_A1, ...ENGLISH_PRE_A1, ...ENGLISH_A1
];

export function validateFoundationCurricula() {
  return validateCurriculum(ALL_FOUNDATION_CURRICULA);
}
