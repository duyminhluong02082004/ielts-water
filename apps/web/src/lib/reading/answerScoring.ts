// ---------------------------------------------------------------------------
// Reading answer scoring equivalence — the single shared definition of "did
// the learner's free-text answer match the authored correctAnswer?"
//
// Scope, deliberately narrow: this module normalizes FORMATTING NOISE only
// (leading/trailing whitespace, repeated internal whitespace, letter case).
// It does not touch punctuation, hyphens, apostrophes, or numeric
// representation — those are answer content, not formatting, until an
// explicit accepted-answer-variants model says a specific question accepts
// more than one form. Normalization must never be stretched to make two
// lexically different answers (e.g. "cortisol" vs "the stress hormone")
// equivalent — that is what accepted variants are for, and that model does
// not exist yet.
//
// lib/reading/ is the existing neutral layer shared by reading-exam and
// reading-study code (see lessonSetupUtils.ts, answerLimitIntegrity.ts,
// already here) — this module only operates on plain strings, so nothing
// downstream needs to import "up" into either reading-exam or reading-study,
// and no cycle is possible.
//
// Not yet wired to any consumer (submit scoring, Attempt Review, Study
// Assist each still carry their own trim/lowercase copy) — that's a
// separate, deliberately isolated wiring batch.
// ---------------------------------------------------------------------------

export function normalizeReadingAnswerForScoring(answer: string): string {
  return answer.trim().replace(/\s+/g, " ").toLowerCase();
}

export function areReadingAnswersEquivalent(
  learnerAnswer: string | undefined,
  acceptedAnswer: string,
): boolean {
  if (!learnerAnswer) return false;

  return (
    normalizeReadingAnswerForScoring(learnerAnswer) ===
    normalizeReadingAnswerForScoring(acceptedAnswer)
  );
}
