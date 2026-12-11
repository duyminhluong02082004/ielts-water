/**
 * PLAN-01 — which lessons make up the entry test.
 *
 * Content only, no logic: the placement flow reads whatever is named here, so
 * moving to a different passage or Listening part is a change to this file.
 * test/placement.e2e-spec.ts checks that everything referenced exists and
 * is complete, so a typo or a retired lesson fails CI instead of production.
 *
 * Reading: "urban-farming-demo" is one complete passage (9 paragraphs, ~700
 * words) with 13 questions (True/False/Not Given, sentence completion, short
 * answer). Not the placeholder "full-reading-test-demo", whose passages are
 * 24-word stubs.
 *
 * Listening: Section 1 of "community-centre-enrolment" — a phone enquiry with
 * 10 questions (2 multiple choice, 8 form completion), the standard Part 1
 * shape.
 */
export const PLACEMENT_CONFIG = {
  reading: {
    lessonSlug: "urban-farming-demo",
    passageNumber: 1,
    /** Shown to the learner and enforced by the web's countdown. */
    timeLimitMinutes: 20,
    /** The word limit the authored lesson states per completion type (the exported content does not carry it). */
    answerLimits: {
      SENTENCE_COMPLETION: { maxWords: 1, hint: "Viết MỘT TỪ cho mỗi chỗ trống." },
      SHORT_ANSWER: { maxWords: 3, hint: "Viết TỐI ĐA BA TỪ cho mỗi câu trả lời." },
    } as Record<string, { maxWords: number; hint: string }>,
    /**
     * Authored spelling variants the exported lesson content does not carry (the Listening keys have their own
     * acceptedAnswers column). Keyed by question number; "metres" is the key, but "meters" is the same word.
     */
    acceptedAnswers: { 6: ["meters"] } as Record<number, string[]>,
  },
  listening: {
    testSlug: "community-centre-enrolment",
    sectionNumber: 1,
  },
  /** Retakes are allowed, but not in a loop: a bound on stored rows per learner per day. */
  maxSubmissionsPerDay: 5,
  /**
   * PLAN-03 — the test is short (about +-0.5 band), so a learner can retake it, but not to chase a lucky score:
   * after a sitting there is a 14-day cooldown. Results saved within `redoWindowHours` of the first result of a
   * sitting belong to the same sitting (a slip or a crash can be redone); the LAST of them counts. Staff roles are exempt.
   */
  retakeCooldownDays: 14,
  redoWindowHours: 24,
} as const;
