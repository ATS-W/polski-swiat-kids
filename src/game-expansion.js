const BANK = {
  Polish: {
    odd: [
      { category: 'Zwierzęta', items: ['kot','pies','krowa'], odd: 'jabłko', emoji: ['🐱','🐶','🐮','🍎'] },
      { category: 'Owoce', items: ['jabłko','banan','gruszka'], odd: 'samochód', emoji: ['🍎','🍌','🍐','🚗'] },
      { category: 'Transport', items: ['auto','pociąg','rower'], odd: 'motyl', emoji: ['🚗','🚆','🚲','🦋'] }
    ],
    sentences: [
      { words: ['To','jest','kot.'], answer: 'To jest kot.', emoji: '🐱' },
      { words: ['Mama','ma','dom.'], answer: 'Mama ma dom.', emoji: '🏠' },
      { words: ['Ala','lubi','psy.'], answer: 'Ala lubi psy.', emoji: '🐶' },
      { words: ['Tata','ma','auto.'], answer: 'Tata ma auto.', emoji: '🚗' }
    ],
    rhymes: [
      { word: 'kot', choices: ['płot','pies','dom'], answer: 'płot', emoji: '🐱' },
      { word: 'mama', choices: ['rama','kot','las'], answer: 'rama', emoji: '👩' },
      { word: 'dom', choices: ['tom','pies','ryba'], answer: 'tom', emoji: '🏠' }
    ]
  },
  English: {
    odd: [
      { category: 'Animals', items: ['cat','dog','cow'], odd: 'apple', emoji: ['🐱','🐶','🐮','🍎'] },
      { category: 'Fruit', items: ['apple','banana','pear'], odd: 'train', emoji: ['🍎','🍌','🍐','🚆'] },
      { category: 'Transport', items: ['car','train','bike'], odd: 'butterfly', emoji: ['🚗','🚆','🚲','🦋'] }
    ],
    sentences: [
      { words: ['This','is','a cat.'], answer: 'This is a cat.', emoji: '🐱' },
      { words: ['I','like','dogs.'], answer: 'I like dogs.', emoji: '🐶' },
      { words: ['Mum','has','a car.'], answer: 'Mum has a car.', emoji: '🚗' },
      { words: ['The','sun','is hot.'], answer: 'The sun is hot.', emoji: '☀️' }
    ],
    rhymes: [
      { word: 'cat', choices: ['hat','dog','sun'], answer: 'hat', emoji: '🐱' },
      { word: 'dog', choices: ['log','cat','bed'], answer: 'log', emoji: '🐶' },
      { word: 'sun', choices: ['fun','car','tree'], answer: 'fun', emoji: '☀️' }
    ]
  }
};

const shuffled = items => {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

export function createOddOneOutRound(language = 'Polish') {
  const bank = BANK[language] || BANK.Polish;
  const item = bank.odd[Math.floor(Math.random() * bank.odd.length)];
  const optionCards = shuffled([...item.items.map((word, index) => ({ word, emoji: item.emoji[index] })), { word: item.odd, emoji: item.emoji[3] }]);
  return { ...item, optionCards, options: optionCards.map(card => card.word) };
}

export function createSentenceRound(language = 'Polish') {
  const bank = BANK[language] || BANK.Polish;
  const item = bank.sentences[Math.floor(Math.random() * bank.sentences.length)];
  return { ...item, tiles: shuffled(item.words.map((word, id) => ({ word, id }))) };
}

export function createRhymeRound(language = 'Polish') {
  const bank = BANK[language] || BANK.Polish;
  const item = bank.rhymes[Math.floor(Math.random() * bank.rhymes.length)];
  return { ...item, options: shuffled(item.choices) };
}

export function evaluateSentence(round, selectedIds) {
  if (!round || !Array.isArray(selectedIds) || selectedIds.length !== round.words.length) return false;
  return selectedIds.map(id => round.words[id]).join(' ') === round.answer;
}

export function gameLanguages() {
  return ['Polish', 'English'];
}
