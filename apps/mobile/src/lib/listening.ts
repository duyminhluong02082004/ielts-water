import { api, type ApiResult } from "./api";
import { collectAllPages, pageQuery } from "./pagedList";

/**
 * MOB-05 — Listening on the app, one section at a time (the website's
 * section practice, lessonId "slug:section-n"). Content comes from the
 * existing /listening API; the recording is the section's script read aloud
 * on the device, as the website reads it in the browser; answers are marked
 * with the website's rule; the attempt is saved through /attempts exactly as
 * the website saves one.
 */

export type ListeningTestSummary = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  topic: string;
  difficulty: string;
  estimatedBand: number | null;
  durationMinutes: number;
  sectionCount: number;
  questionCount: number;
};

export type ListeningOption = { key: string; label: string };

export type ListeningQuestion = {
  id: string;
  questionNumber: number;
  questionType:
    | "MULTIPLE_CHOICE"
    | "FORM_COMPLETION"
    | "NOTE_COMPLETION"
    | "TABLE_COMPLETION"
    | "SENTENCE_COMPLETION"
    | "SUMMARY_COMPLETION"
    | "MATCHING"
    | "MAP_LABELLING";
  questionText: string;
  payload: unknown;
  correctAnswer: string;
  acceptedAnswers: string[];
  explanation: string;
};

export type ScriptLine = { text: string; speaker?: string };

export type ListeningSection = {
  id: string;
  sectionNumber: number;
  title: string | null;
  description: string | null;
  script: unknown;
  questions: ListeningQuestion[];
};

export type ListeningTest = Omit<ListeningTestSummary, "sectionCount" | "questionCount"> & { sections: ListeningSection[] };

/** A question as a phone answers it: pick one option, or type into one blank. */
export type ListeningItem =
  | { kind: "options"; question: ListeningQuestion; prompt: string; options: ListeningOption[] }
  | { kind: "blank"; question: ListeningQuestion; prompt: string };

export const QUESTION_TYPE_LABEL: Record<ListeningQuestion["questionType"], string> = {
  MULTIPLE_CHOICE: "Multiple Choice",
  FORM_COMPLETION: "Form Completion",
  NOTE_COMPLETION: "Note Completion",
  TABLE_COMPLETION: "Table Completion",
  SENTENCE_COMPLETION: "Sentence Completion",
  SUMMARY_COMPLETION: "Summary Completion",
  MATCHING: "Matching",
  MAP_LABELLING: "Map Labelling",
};

/** The website's adaptListeningQuestion, for a phone. */
export function toItem(question: ListeningQuestion): ListeningItem {
  const payload = (question.payload ?? {}) as {
    options?: (string | ListeningOption)[];
    prompt?: string;
    label?: string;
    template?: string;
    rowLabel?: string;
    columnLabel?: string;
  };
  switch (question.questionType) {
    case "MULTIPLE_CHOICE":
    case "MATCHING":
    case "MAP_LABELLING":
      return {
        kind: "options",
        question,
        prompt: payload.prompt || question.questionText,
        // A multiple-choice option is its own answer; matching and map options answer by key.
        options: (payload.options ?? []).map((option) => (typeof option === "string" ? { key: option, label: option } : option)),
      };
    case "FORM_COMPLETION":
      return { kind: "blank", question, prompt: payload.label || question.questionText };
    case "TABLE_COMPLETION":
      return { kind: "blank", question, prompt: payload.rowLabel ? `${payload.rowLabel} — ${payload.columnLabel}:` : question.questionText };
    default:
      return { kind: "blank", question, prompt: payload.template || question.questionText };
  }
}

/** The section's script, line by line, for reading aloud and for the transcript. */
export function scriptLines(section: ListeningSection): ScriptLine[] {
  return Array.isArray(section.script)
    ? (section.script as ScriptLine[]).filter((line) => typeof line?.text === "string" && line.text.trim())
    : [];
}

// Mirrors apps/web/src/lib/listening-exam/answerScoring.ts: formatting noise only.
const normalize = (answer: string) => answer.trim().replace(/\s+/g, " ").toLowerCase();

/** The website's isListeningAnswerCorrect: the key or any accepted alternative. */
export function isCorrect(answer: string, question: ListeningQuestion): boolean {
  if (!answer.trim()) return false;
  return [question.correctAnswer, ...question.acceptedAnswers].some((candidate) => normalize(candidate) === normalize(answer));
}

export const listListeningTests = () =>
  collectAllPages((cursor) => api<{ items: ListeningTestSummary[]; nextCursor: string | null }>(`/listening/tests?${pageQuery(cursor)}`));

export const getListeningTest = (slug: string) => api<ListeningTest>(`/listening/tests/${encodeURIComponent(slug)}`);

/** Saves a finished section to the account, as the website's ListeningExamPage does. */
export async function saveListeningAttempt(input: {
  /** The app's own id for this run: a retried save returns the same attempt. */
  clientRef: string;
  slug: string;
  section: ListeningSection;
  answers: Record<number, string>;
  startedAt: string;
  submittedAt: string;
  timeSpentSeconds: number;
}): Promise<ApiResult<{ id: string }>> {
  const started = await api<{ id: string; status: string }>("/attempts", {
    body: {
      skill: "LISTENING",
      mode: "PRACTICE",
      contentRef: { lessonId: `${input.slug}:section-${input.section.sectionNumber}` },
      startedAt: input.startedAt,
      clientRef: input.clientRef,
    },
  });
  if (!started.ok) return started;
  if (started.data.status === "SUBMITTED") return started;

  const responses = buildResponses(input.section.questions, input.answers);
  return api<{ id: string }>(`/attempts/${started.data.id}/submit`, {
    body: {
      submittedAt: input.submittedAt,
      timeSpentSeconds: input.timeSpentSeconds,
      score: responses.filter((response) => response.isCorrect).length,
      maxScore: responses.length,
      responses,
    },
  });
}

function buildResponses(questions: ListeningQuestion[], answers: Record<number, string>) {
  return questions.map((question) => {
    const answer = answers[question.questionNumber] ?? "";
    const correct = isCorrect(answer, question);
    return {
      responseType: toItem(question).kind === "options" ? "SELECT" : "TEXT",
      questionId: question.questionNumber,
      questionNumber: question.questionNumber,
      userAnswer: answer,
      correctAnswerSnapshot: question.correctAnswer,
      isCorrect: correct,
      score: correct ? 1 : 0,
      maxScore: 1,
    };
  });
}

// Mirrors apps/web/src/lib/listening-exam/listeningBandScore.ts (change both together): an approximate table, full 40-question tests only.
const BAND_THRESHOLDS: { minCorrect: number; band: number }[] = [
  { minCorrect: 39, band: 9 },
  { minCorrect: 37, band: 8.5 },
  { minCorrect: 35, band: 8 },
  { minCorrect: 32, band: 7.5 },
  { minCorrect: 30, band: 7 },
  { minCorrect: 26, band: 6.5 },
  { minCorrect: 23, band: 6 },
  { minCorrect: 18, band: 5.5 },
  { minCorrect: 16, band: 5 },
  { minCorrect: 13, band: 4.5 },
  { minCorrect: 10, band: 4 },
  { minCorrect: 7, band: 3.5 },
  { minCorrect: 5, band: 3 },
  { minCorrect: 3, band: 2.5 },
  { minCorrect: 0, band: 2 },
];

export function listeningBandEstimate(correct: number, total: number): number | undefined {
  if (total !== 40) return undefined;
  return BAND_THRESHOLDS.find((threshold) => correct >= threshold.minCorrect)?.band;
}

/** Every question of the test, in the order the learner meets them. */
export function allQuestions(test: ListeningTest): ListeningQuestion[] {
  return test.sections
    .flatMap((section) => section.questions)
    .sort((a, b) => a.questionNumber - b.questionNumber);
}

/** Correct / total for each question type of the test, in the order the types first appear. */
export function listeningStatsByType(questions: ListeningQuestion[], answers: Record<number, string>): { label: string; correct: number; total: number }[] {
  const stats = new Map<string, { correct: number; total: number }>();
  for (const question of questions) {
    const entry = stats.get(question.questionType) ?? { correct: 0, total: 0 };
    entry.total += 1;
    if (isCorrect(answers[question.questionNumber] ?? "", question)) entry.correct += 1;
    stats.set(question.questionType, entry);
  }
  return [...stats.entries()].map(([key, value]) => ({ label: QUESTION_TYPE_LABEL[key as ListeningQuestion["questionType"]] ?? "Dạng khác", ...value }));
}

/** Saves a finished full test (the website's Mock Test: mode EXAM, lessonId = the test's slug). */
export async function saveListeningExamAttempt(input: {
  clientRef: string;
  test: ListeningTest;
  answers: Record<number, string>;
  startedAt: string;
  submittedAt: string;
  timeSpentSeconds: number;
}): Promise<ApiResult<{ id: string }>> {
  const started = await api<{ id: string; status: string }>("/attempts", {
    body: { skill: "LISTENING", mode: "EXAM", contentRef: { lessonId: input.test.slug }, startedAt: input.startedAt, clientRef: input.clientRef },
  });
  if (!started.ok) return started;
  if (started.data.status === "SUBMITTED") return started;

  const responses = buildResponses(allQuestions(input.test), input.answers);
  const score = responses.filter((response) => response.isCorrect).length;
  const band = listeningBandEstimate(score, responses.length);
  return api<{ id: string }>(`/attempts/${started.data.id}/submit`, {
    body: {
      submittedAt: input.submittedAt,
      timeSpentSeconds: input.timeSpentSeconds,
      score,
      maxScore: responses.length,
      ...(band !== undefined ? { bandEstimate: band } : {}),
      responses,
    },
  });
}
