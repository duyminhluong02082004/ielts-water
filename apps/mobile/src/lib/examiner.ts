import { collectAllPages, pageQuery } from "./pagedList";
import { API_BASE_URL, api } from "./api";
import type { SpeakingRecording, SpeakingTopic } from "./speaking";

/**
 * MOB-14 — the AI examiner and the full Speaking mock test on the app. The
 * same /speaking/examiner API the website's examiner room uses: the examiner
 * script (scripted questions, Part 2's cue card), the examiner's voice (mp3
 * per line), and follow-up questions built on what the learner just said.
 * Answers are ordinary Speaking recordings on an ordinary EXAM attempt whose
 * lessonId is spk-live-NN, so the review, pronunciation, AI assessment and
 * history all work unchanged.
 */

export type ExaminerLine =
  | { id: string; part: 0 | 1 | 2 | 3; kind: "say"; text: string }
  | {
      id: string;
      part: 1 | 2 | 3;
      kind: "ask";
      text: string;
      questionKey: string;
      preparationSeconds: number | null;
      maxAnswerSeconds: number;
      followUp: "ai" | "scripted" | null;
    };

export type ExaminerAskLine = Extract<ExaminerLine, { kind: "ask" }>;

export type ExaminerScript = {
  test: { slug: string; title: string; difficulty: string; estimatedBand: string };
  lessonId: string;
  lines: ExaminerLine[];
  /** Short acknowledgements said while a follow-up is being prepared. */
  fillers: ExaminerLine[];
  cueCard: { questionKey: string; questionText: string; points: string[]; closing: string | null } | null;
  voiceAvailable: boolean;
};

export type ExaminerTurn = {
  key: string;
  parentKey: string;
  part: number;
  questionText: string;
  source: "AI" | "SCRIPTED";
  maxAnswerSeconds: number;
};

/** The suffix the API puts on a follow-up's key (followUpKeyFor in examiner-script.ts). */
export const FOLLOW_UP_SUFFIX = "~follow-up";

export type MockTestSummary = {
  id: string;
  slug: string;
  title: string;
  difficulty: string;
  estimatedBand: string;
  part1TopicSlugs: string[];
  part2TopicSlug: string;
  part3TopicSlug: string;
};

export type MockTest = MockTestSummary & { part1Topics: SpeakingTopic[]; part2Topic: SpeakingTopic; part3Topic: SpeakingTopic };

export const listMockTests = () =>
  collectAllPages((cursor) => api<{ items: MockTestSummary[]; nextCursor: string | null }>(`/speaking/mock-tests?${pageQuery(cursor)}`));

export const getMockTest = (slug: string) => api<MockTest>(`/speaking/mock-tests/${encodeURIComponent(slug)}`);

export const getExaminerScript = (slug: string) => api<ExaminerScript>(`/speaking/examiner/${encodeURIComponent(slug)}/script`);

export const askExaminerFollowUp = (attemptId: string, body: { questionKey: string; transcript?: string }) =>
  api<ExaminerTurn>(`/speaking/examiner/attempts/${encodeURIComponent(attemptId)}/follow-ups`, { body, timeoutMs: 30_000 });

/** The examiner's voice for a scripted line (mp3; 503 when the voice is unavailable). */
export const examinerLineSpeechUrl = (slug: string, lineId: string) =>
  `${API_BASE_URL}/api/v1/speaking/examiner/${encodeURIComponent(slug)}/lines/${encodeURIComponent(lineId)}/speech`;

/** The examiner's voice for one of this session's follow-ups. */
export const examinerTurnSpeechUrl = (attemptId: string, key: string) =>
  `${API_BASE_URL}/api/v1/speaking/examiner/attempts/${encodeURIComponent(attemptId)}/turns/${encodeURIComponent(key)}/speech`;

// --- the examiner attempt (the generic /attempts, skill SPEAKING, mode EXAM) -------------------

export type SpeakingAttempt = {
  id: string;
  status: "IN_PROGRESS" | "SUBMITTED" | "ABANDONED";
  contentRef: { lessonId: string };
  startedAt: string;
  submittedAt: string | null;
  timeSpentSeconds: number | null;
  draftState: unknown;
  responses: { id: string }[];
};

/** An unfinished examiner session for this test, to resume (the website does the same). */
export async function findOpenAttempt(lessonId: string): Promise<{ ok: true; attempt: SpeakingAttempt | null } | { ok: false }> {
  const result = await api<{ items: SpeakingAttempt[] }>("/attempts?skill=SPEAKING&status=IN_PROGRESS&limit=100");
  if (!result.ok) return { ok: false };
  return { ok: true, attempt: result.data.items.find((attempt) => attempt.contentRef.lessonId === lessonId) ?? null };
}

/** Lesson ids of every unfinished Speaking session (to mark tests "đang làm dở"). */
export async function listOpenLessonIds(): Promise<Set<string>> {
  const result = await api<{ items: SpeakingAttempt[] }>("/attempts?skill=SPEAKING&status=IN_PROGRESS&limit=100");
  return new Set(result.ok ? result.data.items.map((attempt) => attempt.contentRef.lessonId) : []);
}

export const startExaminerAttempt = (lessonId: string) =>
  api<SpeakingAttempt>("/attempts", {
    body: { skill: "SPEAKING", mode: "EXAM", contentRef: { lessonId }, startedAt: new Date().toISOString() },
  });

export const saveAttemptDraft = (attemptId: string, draftState: Record<string, unknown>) =>
  api<SpeakingAttempt>(`/attempts/${encodeURIComponent(attemptId)}`, { method: "PATCH", body: { draftState } });

export const abandonAttempt = (attemptId: string) =>
  api<SpeakingAttempt>(`/attempts/${encodeURIComponent(attemptId)}`, { method: "PATCH", body: { status: "ABANDONED" } });

/** The answers already saved on an attempt (a resumed session). */
export const listAttemptRecordings = (attemptId: string) =>
  api<SpeakingRecording[]>(`/speaking/recordings?attemptId=${encodeURIComponent(attemptId)}`);

/** Submits the examiner session: one AUDIO response per saved answer, in script order (each question, then its follow-up). */
export const submitExaminerAttempt = (attemptId: string, order: string[], recordings: Record<string, SpeakingRecording>, timeSpentSeconds: number) =>
  api<{ id: string }>(`/attempts/${encodeURIComponent(attemptId)}/submit`, {
    body: {
      submittedAt: new Date().toISOString(),
      timeSpentSeconds: Math.min(Math.max(Math.round(timeSpentSeconds), 0), 24 * 60 * 60),
      responses: order
        .map((key, index) => ({ key, number: index + 1 }))
        .filter(({ key }) => recordings[key])
        .map(({ key, number }) => ({ responseType: "AUDIO", questionNumber: number, userAnswer: recordings[key].id })),
    },
  });

export const readLineIndex = (draftState: unknown, lineCount: number): number | null => {
  const value = (draftState as { lineIndex?: unknown } | null)?.lineIndex;
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < lineCount ? value : null;
};

// --- history ------------------------------------------------------------------------------------

export type SpeakingProgress = { totalSessions: number; practiceSessions: number; mockTestsCompleted: number; totalRecordings: number };

export const getSpeakingProgress = () => api<SpeakingProgress>("/speaking/progress");

export const listSpeakingHistory = (cursor: string | null) =>
  api<{ items: SpeakingAttempt[]; nextCursor: string | null }>(`/attempts?skill=SPEAKING&status=SUBMITTED&limit=25${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);

/** "Part 1", "Part 2", "Part 3", "Thi thử" or "Giám khảo AI" from a Speaking lesson id (spk-p1-…, spk-mock-…, spk-live-…). */
export function lessonKindLabel(lessonId: string): string {
  if (lessonId.startsWith("spk-live-")) return "Giám khảo AI";
  if (lessonId.startsWith("spk-mock-")) return "Thi thử";
  const part = /^spk-p([123])-/.exec(lessonId)?.[1];
  return part ? `Part ${part}` : "Speaking";
}

/** spk-live-01 is spk-mock-01 taken with the examiner. */
export const mockSlugForLesson = (lessonId: string) => (lessonId.startsWith("spk-live-") ? `spk-mock-${lessonId.slice("spk-live-".length)}` : lessonId);
export const isMockLesson = (lessonId: string) => lessonId.startsWith("spk-live-") || lessonId.startsWith("spk-mock-");
export const liveLessonIdFor = (mockSlug: string) => `spk-live-${mockSlug.replace(/^spk-mock-/, "")}`;
