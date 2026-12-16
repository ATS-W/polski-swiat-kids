// Adaptive English vocabulary review.
// A word enters the review queue after at least two recorded mistakes.
// Three consecutive clean first-try answers remove it from the queue.
export const ENGLISH_REVIEW_ERROR_THRESHOLD = 2;
export const ENGLISH_MASTERY_STREAK = 3;
export const ENGLISH_REVIEW_LIMIT = 5;

export function isEnglishWordMastered(stat = {}) {
  return Number(stat.streak || 0) >= ENGLISH_MASTERY_STREAK;
}

export function isEnglishWordDueForReview(stat = {}) {
  return Number(stat.seen || 0) > 0
    && Number(stat.errors || 0) >= ENGLISH_REVIEW_ERROR_THRESHOLD
    && !isEnglishWordMastered(stat);
}

export function selectEnglishReviewWords(words, stats = {}, limit = ENGLISH_REVIEW_LIMIT) {
  return words
    .filter(word => isEnglishWordDueForReview(stats[word[0]] || {}))
    .sort((a, b) => {
      const x = stats[a[0]] || {};
      const y = stats[b[0]] || {};
      return (Number(y.errors || 0) - Number(y.streak || 0))
        - (Number(x.errors || 0) - Number(x.streak || 0));
    })
    .slice(0, Math.max(0, limit));
}
