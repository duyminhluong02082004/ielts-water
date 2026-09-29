import type { ListeningSection, ListeningTest } from "../../types/listening.types";
import { adaptListeningQuestion, type NormalizedListeningQuestion } from "./listeningContentAdapter";

export type ListeningRunMode = "SECTION" | "FULL_TEST";

export type ResolvedListeningRun = {
  test: ListeningTest;
  mode: ListeningRunMode;
  sectionNumber: number | null;
  sections: ListeningSection[];
  questions: NormalizedListeningQuestion[];
  totalQuestions: number;
  // The exam page's hard countdown. A single section practiced alone gets a
  // fair share of the test's overall duration, not the whole thing — a
  // learner practicing Section 1 of a 30-minute test should not be handed a
  // 30-minute clock for 10 questions. The full Mock Test gets the whole
  // duration, same as a real IELTS Listening section timing.
  timeLimitMinutes: number;
};

const MIN_SECTION_TIME_LIMIT_MINUTES = 4;

/**
 * Resolves a fetched ListeningTest plus an optional section number into the
 * shape ListeningExamPage/ListeningAttemptReviewPage actually consume:
 * normalized questions (see listeningContentAdapter.ts) in the right order,
 * and the section(s) being run. `sectionNumber` absent = the full 4-section
 * Mock Test; present = practicing that one section.
 */
export function resolveListeningRun(test: ListeningTest, sectionNumber?: number): ResolvedListeningRun {
  const sections =
    sectionNumber === undefined
      ? test.sections
      : test.sections.filter((section) => section.sectionNumber === sectionNumber);

  const questions = sections
    .flatMap((section) => section.questions)
    .map(adaptListeningQuestion)
    .sort((a, b) => a.questionNumber - b.questionNumber);

  const timeLimitMinutes =
    sectionNumber === undefined
      ? test.durationMinutes
      : Math.max(MIN_SECTION_TIME_LIMIT_MINUTES, Math.round(test.durationMinutes / Math.max(1, test.sections.length)));

  return {
    test,
    mode: sectionNumber === undefined ? "FULL_TEST" : "SECTION",
    sectionNumber: sectionNumber ?? null,
    sections,
    questions,
    totalQuestions: questions.length,
    timeLimitMinutes,
  };
}
