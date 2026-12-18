import { validateCurriculum } from './schema.js';

const makeLessons = (language, level, moduleId, rows, startOrder = 1) => rows.map(([slug, title, objective], index) => {
  const preA1 = level === 'pre-a1';
  const skills = preA1
    ? ['listening', 'reading']
    : ['listening', 'speaking', 'reading', 'writing'];
  const activityKinds = preA1
    ? ['listen-and-select', 'picture-choice', 'match-pairs']
    : ['listen-and-select', 'picture-choice', 'sentence-build', 'supported-writing'];
  return {
    publicationStatus: 'draft',
    id: language + '-' + (preA1 ? 'pa' : level) + '-' + slug,
    language,
    cefrLevel: level,
    moduleId,
    order: startOrder + index,
    title,
    objectives: [objective],
    vocabulary: [],
    grammar: [],
    skills,
    activities: activityKinds.map((kind, activityIndex) => ({
      kind,
      skills: kind === 'supported-writing' ? ['writing'] : kind === 'sentence-build' ? ['reading', 'writing'] : ['listening', 'reading'],
      requiresKeyboard: false,
      contentStatus: 'lesson-content-to-author'
    })),
    assessment: { passPercent: 80, status: 'assessment-to-author' },
    completionCriteria: { minimumAttempts: 1, status: 'criteria-to-calibrate' },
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
