import { getApiBaseUrl } from "./apiConfig";

/**
 * Browser client for /api/v1/vocabulary — the signed-in learner's saved
 * words on the account (VOC-04, V5-08), and the VOC-11 reads that use them:
 * words behind wrong answers, words to try next, words used in an attempt.
 */

export type ServerVocabularyStatus = "NEW" | "LEARNING" | "KNOWN" | "HIDDEN";
export type ServerVocabularySkill = "READING" | "LISTENING" | "WRITING" | "SPEAKING";
export type ServerVocabularySourceKind = "TEACHER_LEXICON" | "MANUAL_SELECTION" | "QUICK_TRANSLATE" | "MISTAKE_EXPLANATION";
export type ServerReviewMode = "QUICK_RECALL" | "MULTIPLE_CHOICE" | "MATCHING" | "TYPING" | "CLOZE" | "PRODUCTION";
export type ServerReviewResult = "CORRECT" | "WRONG" | "FORGOT" | "EASY";

export type ServerSavedVocabulary = {
  id: string;
  term: string;
  clientItemId: string;
  status: ServerVocabularyStatus;
  difficulty: number;
  note: string | null;
  isFavorite: boolean;
  reviewCount: number;
  correctCount: number;
  wrongCount: number;
  lastReviewedAt: string | null;
  nextReviewAt: string | null;
  reviewIntervalDays: number | null;
  savedAt: string;
  provenance: {
    id: string;
    skill: ServerVocabularySkill;
    sourceKind: ServerVocabularySourceKind;
    contentRef: { lessonId: string; entryId: string | null };
    payload: unknown;
    encounteredAt: string;
  }[];
};

export type SaveVocabularyBody = {
  term: string;
  clientItemId: string;
  savedAt?: string;
  note?: string;
  provenance: {
    skill: ServerVocabularySkill;
    sourceKind: ServerVocabularySourceKind;
    contentRef: { lessonId: string; entryId?: string };
    payload?: Record<string, unknown>;
    encounteredAt?: string;
  };
  initialReviewState?: {
    status: ServerVocabularyStatus;
    difficulty: number;
    reviewCount: number;
    correctCount: number;
    wrongCount: number;
    lastReviewedAt?: string | null;
    nextReviewAt?: string | null;
    reviewIntervalDays?: number | null;
  };
};

export type RecordReviewBody = {
  mode: ServerReviewMode;
  result: ServerReviewResult;
  reviewedAt: string;
  schedule: { status: ServerVocabularyStatus; difficulty: number; nextReviewAt: string; reviewIntervalDays: number };
  expectedReviewCount?: number;
  contextRef?: string;
};

export type MistakeWord = {
  term: string;
  meaning: string;
  context: string | null;
  skill: "READING" | "LISTENING";
  lessonId: string;
  lessonTitle: string | null;
  questionNumber: number;
  savedItemId: string | null;
};

export type PracticeWord = {
  id: string;
  term: string;
  status: string;
  difficulty: number;
  reviewCount: number;
  reviewIntervalDays: number | null;
  nextReviewAt: string | null;
  fromMistake: boolean;
};

export type UsedWord = PracticeWord & { excerpt: string; counted: boolean };

export type WordUsage = { state: "ready" | "pending" | "no_text"; used: UsedWord[] };

export type VocabularyResult<T> = { ok: true; data: T } | { ok: false; status: number | null; code?: string };

async function request<T>(path: string, init?: RequestInit): Promise<VocabularyResult<T>> {
  try {
    const response = await fetch(`${getApiBaseUrl()}/api/v1${path}`, {
      ...init,
      credentials: "include",
      headers: init?.body ? { "Content-Type": "application/json" } : undefined,
    });
    if (!response.ok) {
      // Errors arrive as { error: { code, message } } (PLAT-02 §4.2).
      const body = (await response.json().catch(() => null)) as { error?: { code?: string } } | null;
      return { ok: false, status: response.status, code: body?.error?.code };
    }
    if (response.status === 204) return { ok: true, data: undefined as T };
    return { ok: true, data: (await response.json()) as T };
  } catch {
    return { ok: false, status: null };
  }
}

/** Every saved word on the account, all pages. */
export async function listAllSavedVocabulary(): Promise<VocabularyResult<ServerSavedVocabulary[]>> {
  const items: ServerSavedVocabulary[] = [];
  let cursor: string | null = null;
  do {
    const query: string = cursor ? `?limit=100&cursor=${encodeURIComponent(cursor)}` : "?limit=100";
    const page = await request<{ items: ServerSavedVocabulary[]; nextCursor: string | null }>(`/vocabulary${query}`);
    if (!page.ok) return page;
    items.push(...page.data.items);
    cursor = page.data.nextCursor;
  } while (cursor);
  return { ok: true, data: items };
}

export function saveVocabulary(body: SaveVocabularyBody): Promise<VocabularyResult<ServerSavedVocabulary>> {
  return request("/vocabulary", { method: "POST", body: JSON.stringify(body) });
}

export function updateSavedVocabulary(
  id: string,
  body: { status?: ServerVocabularyStatus; isFavorite?: boolean },
): Promise<VocabularyResult<ServerSavedVocabulary>> {
  return request(`/vocabulary/${id}`, { method: "PATCH", body: JSON.stringify(body) });
}

export function deleteSavedVocabulary(id: string): Promise<VocabularyResult<void>> {
  return request(`/vocabulary/${id}`, { method: "DELETE" });
}

export function recordVocabularyReview(id: string, body: RecordReviewBody): Promise<VocabularyResult<ServerSavedVocabulary>> {
  return request(`/vocabulary/${id}/reviews`, { method: "POST", body: JSON.stringify(body) });
}

export function getMistakeWords(): Promise<VocabularyResult<MistakeWord[]>> {
  return request("/vocabulary/from-mistakes");
}

export function getTargetWords(): Promise<VocabularyResult<PracticeWord[]>> {
  return request("/vocabulary/targets");
}

export function getWordUsage(attemptId: string): Promise<VocabularyResult<WordUsage>> {
  return request(`/vocabulary/usage/${attemptId}`);
}
