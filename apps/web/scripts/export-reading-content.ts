/**
 * RD-01 — exports the published Reading lessons to JSON for the API.
 *
 * Reading content is authored here, in apps/web/src/data/reading, and stays
 * here. The API cannot import apps/web, so this script writes the parts the
 * server needs — paragraphs, questions, answer keys, evidence and the
 * authored explanation — to apps/api/src/reading/content/reading-content.json.
 * The server uses it to check answers against the real key and to ground AI
 * explanations in the real passage.
 *
 * Run after changing Reading content:  npm run reading:export  (in apps/web)
 * The API test suite fails if the export is out of shape, and the API hashes
 * each question (CNT-02) so stale explanations are never reused.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { readingLessonBundles } from "../src/data/reading/reading-lessons";
import type { ReadingLesson } from "../src/types/reading.types";

const OUTPUT = resolve(__dirname, "../../api/src/reading/content/reading-content.json");

const lessons = readingLessonBundles
  .map(({ lesson }) => lesson as ReadingLesson)
  .filter((lesson) => lesson.status === "PUBLISHED")
  .map((lesson) => {
    const paragraphIds = new Set(lesson.paragraphs.map((paragraph) => paragraph.id));
    return {
      slug: lesson.testId,
      title: lesson.title,
      paragraphs: lesson.paragraphs.map((paragraph) => ({
        id: paragraph.id,
        label: paragraph.label,
        passageNumber: paragraph.passageNumber ?? 1,
        text: paragraph.text,
      })),
      questions: lesson.questions.map((question) => {
        const group = lesson.questionGroups.find((candidate) => candidate.questionIds.includes(question.id));
        return {
          id: question.id,
          questionNumber: question.questionNumber,
          passageNumber: question.passageNumber ?? 1,
          questionType: question.questionType,
          questionText: question.questionText,
          options: question.options ?? [],
          groupInstruction: group?.instruction ?? "",
          groupOptions: (group?.options ?? []).map((option) => ({ value: option.value, label: option.label })),
          correctAnswer: question.correctAnswer,
          // Two authoring styles exist: `evidence` is either a paragraph id
          // (with the quote in evidenceText) or the quote itself.
          evidenceParagraphId: paragraphIds.has(question.evidence) ? question.evidence : null,
          evidenceText: question.evidenceText ?? (paragraphIds.has(question.evidence) ? null : question.evidence),
          explanationVi: question.explanationVi,
        };
      }),
    };
  });

mkdirSync(dirname(OUTPUT), { recursive: true });
writeFileSync(OUTPUT, `${JSON.stringify({ generatedBy: "apps/web/scripts/export-reading-content.ts", lessons }, null, 2)}\n`);
console.log(`Exported ${lessons.length} Reading lessons (${lessons.reduce((sum, lesson) => sum + lesson.questions.length, 0)} questions) to ${OUTPUT}`);
