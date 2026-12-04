import AsyncStorage from "@react-native-async-storage/async-storage";
import { collectAllPages, pageQuery } from "./pagedList";
import { api, type ApiResult } from "./api";

/**
 * MOB-06 — Writing on the app. Tasks come from the existing /writing API; an
 * essay is drafted on the device (kept in AsyncStorage, so leaving the app
 * never loses it) and submitted through /attempts exactly as the website
 * submits one; the AI assessment is the website's (WRT-07), asked for and
 * read through the same endpoints.
 */

export type WritingTaskSummary = {
  id: string;
  slug: string;
  title: string;
  task: number;
  category: string;
  variant: string | null;
  topic: string;
  difficulty: string;
  estimatedBand: string;
  promptText: string;
  minimumWords: number;
  recommendedMinutes: number;
};

export type WritingTask = WritingTaskSummary & {
  instruction: string;
  chart: unknown;
  requirements: string[];
  outline: string[];
  keyIdeas: string[];
  keyFeatures: string[];
};

export type CriterionResult = { band: number; strengths: string[]; weaknesses: string[]; improvements: string[] };

export type WritingCorrection = {
  criterion: "task" | "coherence" | "lexical" | "grammar";
  type: "grammar" | "vocabulary" | "spelling" | "punctuation" | "cohesion" | "task";
  original: string;
  correction: string;
  issue: string;
  explanation: string;
};

export type WritingAssessment = {
  aiAvailable: boolean;
  assessable: boolean;
  wordCount: number;
  minimumWords: number;
  status: "not_requested" | "pending" | "processing" | "completed" | "failed";
  result: {
    taskType: "TASK_1" | "TASK_2";
    estimatedTaskBand: number;
    criteria: {
      taskAchievement?: CriterionResult;
      taskResponse?: CriterionResult;
      coherenceCohesion: CriterionResult;
      lexicalResource: CriterionResult;
      grammaticalRangeAccuracy: CriterionResult;
    };
    languageCorrections: WritingCorrection[];
    priorityImprovements: string[];
    summary: string;
  } | null;
};

export type WritingAttempt = {
  id: string;
  status: string;
  contentRef: { lessonId: string };
  submittedAt: string | null;
  timeSpentSeconds: number | null;
  responses: { responseType: string; userAnswer: string }[];
};

export const CATEGORY_LABEL: Record<string, string> = {
  LINE_GRAPH: "Line graph",
  BAR_CHART: "Bar chart",
  PIE_CHART: "Pie chart",
  TABLE: "Table",
  PROCESS: "Process",
  MAP: "Map",
  MIXED: "Mixed charts",
  OPINION: "Opinion",
  DISCUSSION: "Discussion",
  ADVANTAGE_DISADVANTAGE: "Advantages & disadvantages",
  PROBLEM_SOLUTION: "Problem & solution",
  TWO_PART: "Two-part question",
};

/** The API's own count (apps/api/src/writing/word-count.ts): a token with a letter or digit is a word. */
export function countWords(text: string): number {
  if (!text) return 0;
  return text.split(/\s+/).filter((token) => /[\p{L}\p{N}]/u.test(token)).length;
}

export const listWritingTasks = (task: 1 | 2) =>
  collectAllPages((cursor) => api<{ items: WritingTaskSummary[]; nextCursor: string | null }>(`/writing/tasks?task=${task}&${pageQuery(cursor)}`));

// `draftStartedAt`: a local draft begun before an admin hid the prompt may still be opened and submitted for 24 h (ADM-02).
export const getWritingTask = (slug: string, draftStartedAt?: string) =>
  api<WritingTask>(`/writing/tasks/${encodeURIComponent(slug)}${draftStartedAt ? `?draftStartedAt=${encodeURIComponent(draftStartedAt)}` : ""}`);

export const getAttempt = (id: string) => api<WritingAttempt>(`/attempts/${encodeURIComponent(id)}`);

export const getAssessment = (attemptId: string) => api<WritingAssessment>(`/writing/attempts/${encodeURIComponent(attemptId)}/assessment`);

export const requestAssessment = (attemptId: string) =>
  api<WritingAssessment>(`/writing/attempts/${encodeURIComponent(attemptId)}/assessment`, { method: "POST" });

/** Submits an essay as the website does (start, then submit with one ESSAY response). */
export async function submitEssay(input: {
  clientRef: string;
  slug: string;
  essay: string;
  startedAt: string;
  timeSpentSeconds: number;
}): Promise<ApiResult<{ id: string }>> {
  const started = await api<{ id: string; status: string }>("/attempts", {
    body: { skill: "WRITING", mode: "PRACTICE", contentRef: { lessonId: input.slug }, startedAt: input.startedAt, clientRef: input.clientRef },
  });
  if (!started.ok) return started;
  if (started.data.status === "SUBMITTED") return started;
  return api<{ id: string }>(`/attempts/${started.data.id}/submit`, {
    body: {
      submittedAt: new Date().toISOString(),
      timeSpentSeconds: input.timeSpentSeconds,
      responses: [{ responseType: "ESSAY", userAnswer: input.essay }],
    },
  });
}

// ---- drafts, on the device ----

export type WritingDraft = { text: string; startedAt: string; clientRef: string; updatedAt: string };

const draftKey = (slug: string) => `ielts-water:writing-draft:${slug}`;

export async function loadDraft(slug: string): Promise<WritingDraft | null> {
  try {
    const raw = await AsyncStorage.getItem(draftKey(slug));
    return raw ? (JSON.parse(raw) as WritingDraft) : null;
  } catch {
    return null;
  }
}

export async function saveDraft(slug: string, draft: WritingDraft): Promise<void> {
  try {
    await AsyncStorage.setItem(draftKey(slug), JSON.stringify(draft));
  } catch {
    // Storage full or unavailable: the essay is still on screen.
  }
}

export async function clearDraft(slug: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(draftKey(slug));
  } catch {
    // nothing to do
  }
}
