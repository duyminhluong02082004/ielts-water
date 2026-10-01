import exported from "./content/reading-content.json";

/**
 * RD-01 — the published Reading lessons as the server sees them, exported
 * from apps/web's authored data by apps/web/scripts/export-reading-content.ts.
 * Read-only here: the source of truth for Reading content stays in apps/web.
 */

export type ReadingParagraph = { id: string; label: string; passageNumber: number; text: string };

export type ReadingQuestion = {
  id: number;
  questionNumber: number;
  passageNumber: number;
  questionType: string;
  questionText: string;
  options: string[];
  groupInstruction: string;
  groupOptions: { value: string; label: string }[];
  correctAnswer: string;
  evidenceParagraphId: string | null;
  evidenceText: string | null;
  explanationVi: string;
};

export type ReadingLesson = { slug: string; title: string; paragraphs: ReadingParagraph[]; questions: ReadingQuestion[] };

const lessons = (exported as { lessons: ReadingLesson[] }).lessons;
const bySlug = new Map(lessons.map((lesson) => [lesson.slug, lesson]));

export function readingLessons(): readonly ReadingLesson[] {
  return lessons;
}

export function findReadingLesson(slug: string): ReadingLesson | null {
  return bySlug.get(slug) ?? null;
}

/** The paragraphs of the passage a question belongs to. */
export function passageFor(lesson: ReadingLesson, question: ReadingQuestion): ReadingParagraph[] {
  const passage = lesson.paragraphs.filter((paragraph) => paragraph.passageNumber === question.passageNumber);
  return passage.length ? passage : lesson.paragraphs;
}

// Mirrors apps/web/src/lib/reading/answerScoring.ts (trim, collapse spaces,
// lowercase) — apps/api cannot import apps/web, same call as word-count.ts.
export function normalizeReadingAnswer(answer: string): string {
  return answer.trim().replace(/\s+/g, " ").toLowerCase();
}

export function isReadingAnswerCorrect(userAnswer: string, correctAnswer: string): boolean {
  const normalized = normalizeReadingAnswer(userAnswer);
  return normalized.length > 0 && normalized === normalizeReadingAnswer(correctAnswer);
}
