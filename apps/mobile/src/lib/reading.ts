import { api, type ApiResult } from "./api";

/**
 * MOB-04 — Reading on the app. Lessons come from the API (the app bundles no
 * content); answers are marked by the server with the website's rule; the
 * finished attempt is saved to the account exactly as the website syncs one
 * (POST /attempts with a clientRef, then submit), so Progress, the mistake
 * profile and the study streak count it the same way.
 */

export type ReadingLessonSummary = {
  slug: string;
  title: string;
  passageCount: number;
  questionCount: number;
  questionTypes: string[];
};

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
};

export type ReadingLesson = { slug: string; title: string; paragraphs: ReadingParagraph[]; questions: ReadingQuestion[] };

export type ReadingCheck = {
  score: number;
  maxScore: number;
  results: {
    questionId: number;
    userAnswer: string;
    correctAnswer: string;
    isCorrect: boolean;
    explanationVi: string;
    evidenceParagraphId: string | null;
    evidenceText: string | null;
  }[];
};

export type ParaphraseRelation = "same_meaning" | "synonym" | "opposite" | "broader_narrower" | "not_stated";

export type ParaphraseMap = {
  paragraphId: string;
  paragraphLabel: string;
  pairs: { question: string; passage: string; relation: ParaphraseRelation; note: string }[];
  takeaway: string;
};

export const RELATION_LABEL: Record<ParaphraseRelation, string> = {
  same_meaning: "Cùng nghĩa, khác cách nói",
  synonym: "Từ đồng nghĩa",
  opposite: "Ngược nghĩa",
  broader_narrower: "Rộng hơn / hẹp hơn",
  not_stated: "Bài không nói chi tiết này",
};

/** Learner-facing names of the question types the lessons use. */
export const QUESTION_TYPE_LABEL: Record<string, string> = {
  TRUE_FALSE_NOT_GIVEN: "True / False / Not Given",
  YES_NO_NOT_GIVEN: "Yes / No / Not Given",
  MULTIPLE_CHOICE: "Multiple Choice",
  MULTIPLE_SELECTION: "Chọn nhiều đáp án",
  MATCHING_HEADINGS: "Matching Headings",
  MATCHING_INFORMATION: "Matching Information",
  MATCHING_FEATURES: "Matching Features",
  MATCHING_SENTENCE_ENDINGS: "Matching Sentence Endings",
  SENTENCE_COMPLETION: "Sentence Completion",
  SUMMARY_COMPLETION: "Summary Completion",
  TABLE_COMPLETION: "Table Completion",
  FLOW_CHART_COMPLETION: "Flow-chart Completion",
  DIAGRAM_LABELING: "Diagram Labelling",
  SHORT_ANSWER: "Short Answer",
};

/** How a question is answered on a phone. */
export type AnswerKind =
  | { kind: "choice"; choices: { value: string; label: string }[] }
  | { kind: "pick"; choices: { value: string; label: string }[] }
  | { kind: "text" };

// "A. They climb trees…" → value "A": the website stores the letter.
const LETTERED = /^([A-Z])[.)]\s+(.*)$/;

export function answerKind(question: ReadingQuestion): AnswerKind {
  if (question.options.length > 0) {
    return {
      kind: "choice",
      choices: question.options.map((option) => {
        const match = LETTERED.exec(option.trim());
        return match ? { value: match[1], label: option.trim() } : { value: option, label: option };
      }),
    };
  }
  if (question.groupOptions.length > 0) {
    // A shared list (headings, features, endings): long, so it opens as a list to pick from.
    return { kind: "pick", choices: question.groupOptions.map((option) => ({ value: option.value, label: option.label })) };
  }
  return { kind: "text" };
}

/** The response type the website records for each way of answering. */
function responseType(question: ReadingQuestion): "TEXT" | "SELECT" {
  return answerKind(question).kind === "text" ? "TEXT" : "SELECT";
}

export function paragraphLabel(label: string): string {
  return `Paragraph ${label}`;
}

export const listReadingLessons = () => api<ReadingLessonSummary[]>("/reading/lessons");

export const getReadingLesson = (slug: string) => api<ReadingLesson>(`/reading/lessons/${encodeURIComponent(slug)}`);

// `startedAt` lets a lesson hidden after the learner began still be marked (ADM-02: 24 h grace for drafts begun before the hide).
export const checkReadingAnswers = (slug: string, answers: Record<number, string>, startedAt?: string) =>
  api<ReadingCheck>(`/reading/lessons/${encodeURIComponent(slug)}/check`, {
    body: { answers: Object.fromEntries(Object.entries(answers).map(([id, answer]) => [id, answer.slice(0, 300)])), ...(startedAt ? { startedAt } : {}) },
  });

export const listParaphraseMaps = (slug: string) =>
  api<{ aiAvailable: boolean; items: { questionId: number; status: string; map: ParaphraseMap | null }[] }>(
    `/reading/lessons/${encodeURIComponent(slug)}/paraphrase-maps`,
  );

/**
 * Saves a finished attempt to the account — the website's syncReadingAttempt,
 * with the app's own clientRef so a retry after a dropped connection returns
 * the same attempt rather than a second one.
 */
export async function saveReadingAttempt(input: {
  /** MOB-13: "EXAM" for a timed sitting; everything else is practice. */
  mode?: "PRACTICE" | "EXAM";
  bandEstimate?: number;
  clientRef: string;
  lesson: ReadingLesson;
  check: ReadingCheck;
  startedAt: string;
  submittedAt: string;
  timeSpentSeconds: number;
}): Promise<ApiResult<{ id: string }>> {
  const started = await api<{ id: string; status: string }>("/attempts", {
    body: {
      skill: "READING",
      mode: input.mode ?? "PRACTICE",
      contentRef: { lessonId: input.lesson.slug },
      startedAt: input.startedAt,
      clientRef: input.clientRef,
    },
  });
  if (!started.ok) return started;
  if (started.data.status === "SUBMITTED") return started;

  const questions = new Map(input.lesson.questions.map((question) => [question.id, question]));
  return api<{ id: string }>(`/attempts/${started.data.id}/submit`, {
    body: {
      submittedAt: input.submittedAt,
      timeSpentSeconds: input.timeSpentSeconds,
      score: input.check.score,
      maxScore: input.check.maxScore,
      ...(input.bandEstimate !== undefined ? { bandEstimate: input.bandEstimate } : {}),
      responses: input.check.results.map((result) => {
        const question = questions.get(result.questionId);
        return {
          responseType: question ? responseType(question) : "TEXT",
          questionId: result.questionId,
          questionNumber: question?.questionNumber,
          userAnswer: result.userAnswer,
          correctAnswerSnapshot: result.correctAnswer,
          isCorrect: result.isCorrect,
        };
      }),
    },
  });
}

export function newClientRef(slug: string): string {
  return `app-${slug}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** MOB-13: the website's timed test is the official 60 minutes, for a full 3-passage test only. */
export const READING_EXAM_MINUTES = 60;

export function passageNumbers(lesson: ReadingLesson): number[] {
  return [...new Set(lesson.questions.map((question) => question.passageNumber))].sort((a, b) => a - b);
}

/** The website's getCanUseTimedTest: three passages and 36-42 questions. */
export function canSitReadingExam(lesson: ReadingLesson): boolean {
  const count = lesson.questions.length;
  return passageNumbers(lesson).length === 3 && count >= 36 && count <= 42;
}

/** The website's getReadingBandEstimate: (correct / total) x 9 to the nearest half band, only for a full-length test. */
export function readingBandEstimate(correct: number, total: number): number | undefined {
  if (total < 36 || total > 42) return undefined;
  return Math.round(((correct / total) * 9) * 2) / 2;
}

/** Correct / total for each question type of the lesson, in the order the types first appear. */
export function readingStatsByType(lesson: ReadingLesson, check: ReadingCheck): { label: string; correct: number; total: number }[] {
  const typeOf = new Map(lesson.questions.map((question) => [question.id, question.questionType]));
  const stats = new Map<string, { correct: number; total: number }>();
  for (const result of check.results) {
    const key = typeOf.get(result.questionId) ?? "OTHER";
    const entry = stats.get(key) ?? { correct: 0, total: 0 };
    entry.total += 1;
    if (result.isCorrect) entry.correct += 1;
    stats.set(key, entry);
  }
  return [...stats.entries()].map(([key, value]) => ({ label: QUESTION_TYPE_LABEL[key] ?? "Dạng khác", ...value }));
}
