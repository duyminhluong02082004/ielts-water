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

/**
 * "Choose N letters" (MULTIPLE_SELECTION) questions share one pool of letters
 * and earn one mark per correct letter in ANY order, but each question stores
 * its own key. Mirrors apps/web/src/lib/reading/multiSelectScoring.ts: the
 * letters a learner gave across one group are re-assigned so each correct
 * letter sits on the question whose key it is and wrong letters fill the
 * remaining slots. Duplicates count once; blanks stay blank. Returns a new map
 * (answers outside such groups are copied as they are; questions missing from
 * `answers` are never added).
 *
 * A group is MULTIPLE_SELECTION questions sharing passage and instruction (the
 * export carries no group id); the web uses the group's questionType, the same
 * rule. A test guards that no two such groups share passage and instruction.
 */
export function canonicalizeMultiSelectAnswers(lesson: ReadingLesson, answers: ReadonlyMap<number, string>): Map<number, string> {
  const result = new Map(answers);
  const groups = new Map<string, ReadingQuestion[]>();
  for (const question of lesson.questions) {
    if (question.questionType !== "MULTIPLE_SELECTION") continue;
    const key = `${question.passageNumber}|${question.groupInstruction}`;
    groups.set(key, [...(groups.get(key) ?? []), question]);
  }

  for (const allSlots of groups.values()) {
    // Only the questions the caller actually has (a scoped attempt may hold part of a group): absent ids stay absent.
    const slots = allSlots.filter((slot) => answers.has(slot.id));
    if (slots.length === 0) continue;
    const selected: string[] = [];
    for (const slot of slots) {
      const value = answers.get(slot.id)?.trim();
      if (value && !selected.some((chosen) => normalizeReadingAnswer(chosen) === normalizeReadingAnswer(value))) selected.push(value);
    }
    const placed = new Map<number, string>();
    for (const slot of slots) {
      const match = selected.find((value) => normalizeReadingAnswer(value) === normalizeReadingAnswer(slot.correctAnswer));
      if (match !== undefined) {
        placed.set(slot.id, match);
        selected.splice(selected.indexOf(match), 1);
      }
    }
    for (const slot of slots) {
      if (!placed.has(slot.id)) placed.set(slot.id, selected.shift() ?? "");
    }
    for (const [id, value] of placed) result.set(id, value);
  }
  return result;
}
