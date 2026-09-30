import type { AssessedPhoneme } from "./pronunciation.types";

export type WordStatus = "CORRECT" | "NEEDS_IMPROVEMENT" | "INCORRECT";

// The one place the ✓ / ⚠ / ✗ lines are drawn. Scores are the provider's
// 0-100 pronunciation accuracy for that word — not an IELTS band.
export const CORRECT_FROM = 80;
export const NEEDS_IMPROVEMENT_FROM = 60;
const WEAK_PHONEME_BELOW = 60;

export function wordStatus(score: number | null, errorType: string | null): WordStatus {
  if (score === null) return errorType && errorType !== "None" ? "INCORRECT" : "NEEDS_IMPROVEMENT";
  if (errorType === "Mispronunciation" && score >= CORRECT_FROM) return "NEEDS_IMPROVEMENT";
  if (score >= CORRECT_FROM) return "CORRECT";
  if (score >= NEEDS_IMPROVEMENT_FROM) return "NEEDS_IMPROVEMENT";
  return "INCORRECT";
}

/**
 * Learner-facing feedback built only from what the provider measured. A sound
 * is named only when the provider scored that phoneme low — nothing here
 * guesses at a cause the data does not show.
 */
export function wordFeedback(status: WordStatus, phonemes: AssessedPhoneme[]): string {
  const weak = phonemes
    .filter((phoneme): phoneme is { phoneme: string; score: number } => phoneme.score !== null && phoneme.score < WEAK_PHONEME_BELOW)
    .sort((a, b) => a.score - b.score)
    .slice(0, 2);
  const weakLine = weak.length
    ? ` Âm cần chú ý: ${weak.map((phoneme) => `/${phoneme.phoneme}/ (${Math.round(phoneme.score)}/100)`).join(", ")}.`
    : "";

  switch (status) {
    case "CORRECT":
      return "Phát âm rõ ràng.";
    case "NEEDS_IMPROVEMENT":
      return `Gần đúng. Nghe lại đoạn này và nói rõ hơn.${weakLine}`;
    case "INCORRECT":
      return `Từ này chưa được phát âm rõ. Hãy nghe lại và luyện riêng từ này.${weakLine}`;
  }
}
