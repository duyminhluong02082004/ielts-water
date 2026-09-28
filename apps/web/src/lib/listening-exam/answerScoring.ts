// The Listening equivalent of lib/reading/answerScoring.ts's equivalence
// check — deliberately the same narrow scope (formatting noise only:
// whitespace, case), not a separate module reused across skills, since
// each skill's answer format is genuinely its own business (Reading's own
// comment makes the same call). A second Listening-specific concern this
// module intentionally does NOT touch yet: numeric transcription variants
// ("45" vs "forty-five") — the demo lesson's answers are authored as the
// digit form a learner would actually type, so this isn't needed today.

export function normalizeListeningAnswerForScoring(answer: string): string {
  return answer.trim().replace(/\s+/g, " ").toLowerCase();
}

export function areListeningAnswersEquivalent(
  learnerAnswer: string | undefined,
  acceptedAnswer: string,
): boolean {
  if (!learnerAnswer) return false;

  return (
    normalizeListeningAnswerForScoring(learnerAnswer) ===
    normalizeListeningAnswerForScoring(acceptedAnswer)
  );
}
