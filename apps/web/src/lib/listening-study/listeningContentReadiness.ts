import type { ListeningTest } from "../../types/listening.types";

/**
 * Mirrors lib/reading-study/readingLessonReadiness.ts's role for Listening —
 * not wired into a UI yet (there is no Teacher Readiness Audit for Listening
 * in this pass), but keeps the same shape available so one can be added
 * later without a new pipeline stage.
 */

export type ListeningReadinessIssue = {
  sectionNumber: number;
  questionNumber?: number;
  message: string;
};

export function auditListeningTestReadiness(test: ListeningTest): ListeningReadinessIssue[] {
  const issues: ListeningReadinessIssue[] = [];

  for (const section of test.sections) {
    if (section.transcript.length === 0) {
      issues.push({ sectionNumber: section.sectionNumber, message: "No transcript segments." });
    }
    if (!section.audioUrl && section.script.length === 0) {
      issues.push({
        sectionNumber: section.sectionNumber,
        message: "No audioUrl and no script — nothing for the player to play.",
      });
    }

    for (const question of section.questions) {
      if (!question.explanation.trim()) {
        issues.push({
          sectionNumber: section.sectionNumber,
          questionNumber: question.questionNumber,
          message: "Missing explanation.",
        });
      }
      if (!question.correctAnswer.trim()) {
        issues.push({
          sectionNumber: section.sectionNumber,
          questionNumber: question.questionNumber,
          message: "Missing correctAnswer.",
        });
      }
    }
  }

  if (test.vocabulary.length === 0) {
    issues.push({ sectionNumber: 0, message: "No vocabulary entries for this test." });
  }

  return issues;
}
