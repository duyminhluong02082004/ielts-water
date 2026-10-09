import { api, type ApiResult } from "./api";

/**
 * MOB-08 — Vocabulary on the app, straight against the account
 * (/api/v1/vocabulary). The website keeps its own browser copy and syncs it
 * with the account (VOC-04), so a word saved, reviewed or favourited here
 * reaches the website on its next sync, and the other way round.
 *
 * The review schedule is computed here, as on the website: the server
 * records it and never re-derives it (BE-03). The scheduler below is a copy
 * of apps/web/src/lib/vocabulary/reviewScheduler.ts — change both together.
 */

export type WordStatus = "NEW" | "LEARNING" | "KNOWN" | "HIDDEN";

export type SavedWord = {
  id: string;
  term: string;
  clientItemId: string;
  status: WordStatus;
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
    skill: "READING" | "LISTENING" | "WRITING" | "SPEAKING";
    sourceKind: "TEACHER_LEXICON" | "MANUAL_SELECTION" | "QUICK_TRANSLATE" | "MISTAKE_EXPLANATION";
    contentRef: { lessonId: string; entryId: string | null };
    payload: unknown;
  }[];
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

export const STATUS_LABEL: Record<WordStatus, string> = { NEW: "Mới", LEARNING: "Đang học", KNOWN: "Đã thuộc", HIDDEN: "Đã ẩn" };

const SKILL_LABEL: Record<SavedWord["provenance"][number]["skill"], string> = {
  READING: "Reading",
  LISTENING: "Listening",
  WRITING: "Writing",
  SPEAKING: "Speaking",
};

/** What the website stored with the word when it was saved (VOC-04 payload), if anything. */
export function wordDetails(word: SavedWord): { meaning: string | null; context: string | null; source: string } {
  const first = word.provenance[0];
  const payload = (first?.payload ?? {}) as { translation?: unknown; contextSentence?: unknown; lessonTitle?: unknown };
  const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);
  const lesson = text(payload.lessonTitle);
  return {
    meaning: text(payload.translation),
    context: text(payload.contextSentence),
    source: first ? `${SKILL_LABEL[first.skill]}${lesson ? ` · ${lesson}` : ""}${first.sourceKind === "MISTAKE_EXPLANATION" ? " · từ câu làm sai" : ""}` : "",
  };
}

/** Due now: never scheduled, or its time has come (the server's own dueOnly rule). */
export function isDue(word: SavedWord, now = Date.now()): boolean {
  if (word.status === "HIDDEN") return false;
  return !word.nextReviewAt || Date.parse(word.nextReviewAt) <= now;
}

// ---- scheduler: a copy of apps/web/src/lib/vocabulary/reviewScheduler.ts ----

export type Grade = "again" | "hard" | "good" | "easy";
export const GRADES: Grade[] = ["again", "hard", "good", "easy"];
export const GRADE_LABEL: Record<Grade, string> = { again: "Quên", hard: "Khó", good: "Nhớ", easy: "Dễ" };

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const RELEARN_DELAY_MINUTES = 10;
const KNOWN_INTERVAL_DAYS = 21;
const MAX_INTERVAL_DAYS = 180;

function easeFactor(difficulty: number): number {
  return [2.8, 2.5, 2.2, 1.9, 1.7][clampDifficulty(difficulty) - 1];
}

function clampDifficulty(value: number): 1 | 2 | 3 | 4 | 5 {
  if (!Number.isFinite(value)) return 3;
  return Math.min(5, Math.max(1, Math.round(value))) as 1 | 2 | 3 | 4 | 5;
}

function clampInterval(days: number): number {
  if (!Number.isFinite(days) || days <= 0) return 0;
  return Math.min(MAX_INTERVAL_DAYS, Math.round(days));
}

export function nextSchedule(grade: Grade, word: Pick<SavedWord, "reviewIntervalDays" | "difficulty">, now: Date) {
  const previous = clampInterval(word.reviewIntervalDays ?? 0);
  const previousDifficulty = clampDifficulty(word.difficulty);
  const ease = easeFactor(previousDifficulty);
  let intervalDays: number;
  let difficulty: 1 | 2 | 3 | 4 | 5;
  switch (grade) {
    case "again":
      intervalDays = 0;
      difficulty = clampDifficulty(previousDifficulty + 1);
      break;
    case "hard":
      intervalDays = previous === 0 ? 1 : clampInterval(previous * 1.2);
      difficulty = clampDifficulty(previousDifficulty + 1);
      break;
    case "easy":
      intervalDays = previous === 0 ? 4 : clampInterval(Math.max(4, previous * ease * 1.4));
      difficulty = clampDifficulty(previousDifficulty - 1);
      break;
    default:
      intervalDays = previous === 0 ? 1 : previous === 1 ? 3 : clampInterval(previous * ease);
      difficulty = previousDifficulty;
  }
  const next = intervalDays === 0 ? now.getTime() + RELEARN_DELAY_MINUTES * 60 * 1000 : now.getTime() + intervalDays * MS_PER_DAY;
  return {
    intervalDays,
    difficulty,
    status: (intervalDays >= KNOWN_INTERVAL_DAYS ? "KNOWN" : "LEARNING") as WordStatus,
    nextReviewAt: new Date(next).toISOString(),
    result: (grade === "again" ? "FORGOT" : grade === "easy" ? "EASY" : "CORRECT") as "FORGOT" | "EASY" | "CORRECT",
  };
}

export function intervalLabel(days: number): string {
  if (days <= 0) return `<${RELEARN_DELAY_MINUTES} phút`;
  if (days === 1) return "1 ngày";
  if (days < 30) return `${days} ngày`;
  const months = Math.round(days / 30);
  return months <= 1 ? "1 tháng" : `${months} tháng`;
}

/** The website's formatDueLabel. */
export function dueLabel(word: SavedWord, now = Date.now()): string {
  if (!word.nextReviewAt) return "Chưa ôn lần nào";
  const diff = Date.parse(word.nextReviewAt) - now;
  if (Number.isNaN(diff)) return "Chưa ôn lần nào";
  if (diff <= 0) return "Đến hạn ôn";
  const days = Math.ceil(diff / MS_PER_DAY);
  if (word.reviewCount === 0) return `Ôn lần đầu sau ${intervalLabel(days)}`;
  return days <= 1 ? "Ôn lại trong hôm nay" : `Ôn lại sau ${intervalLabel(days)}`;
}

// ---- API ----

export async function listAllWords(): Promise<ApiResult<SavedWord[]>> {
  const words: SavedWord[] = [];
  let cursor: string | null = null;
  do {
    const page: ApiResult<{ items: SavedWord[]; nextCursor: string | null }> = await api<{ items: SavedWord[]; nextCursor: string | null }>(`/vocabulary?limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
    if (!page.ok) return page;
    words.push(...page.data.items);
    cursor = page.data.nextCursor;
  } while (cursor);
  return { ok: true, data: words, status: 200 };
}

export const getWord = (id: string) => api<SavedWord>(`/vocabulary/${encodeURIComponent(id)}`);

export const updateWord = (id: string, body: { status?: WordStatus; isFavorite?: boolean }) =>
  api<SavedWord>(`/vocabulary/${encodeURIComponent(id)}`, { method: "PATCH", body });

export const deleteWord = (id: string) => api<void>(`/vocabulary/${encodeURIComponent(id)}`, { method: "DELETE" });

export const getMistakeWords = () => api<MistakeWord[]>("/vocabulary/from-mistakes");

/** Records one graded flashcard, refusing it if the word was reviewed elsewhere meanwhile. */
export function reviewWord(word: SavedWord, grade: Grade, now = new Date()) {
  const schedule = nextSchedule(grade, word, now);
  return api<SavedWord>(`/vocabulary/${encodeURIComponent(word.id)}/reviews`, {
    body: {
      mode: "QUICK_RECALL",
      result: schedule.result,
      reviewedAt: now.toISOString(),
      expectedReviewCount: word.reviewCount,
      schedule: { status: schedule.status, difficulty: schedule.difficulty, nextReviewAt: schedule.nextReviewAt, reviewIntervalDays: schedule.intervalDays },
    },
  });
}

/** Saves a word from a wrong answer's explanation, as the website's "Lưu để ôn" does. */
export function saveMistakeWord(word: MistakeWord) {
  return api<SavedWord>("/vocabulary", {
    body: {
      term: word.term,
      clientItemId: `app-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      provenance: {
        skill: word.skill,
        sourceKind: "MISTAKE_EXPLANATION",
        contentRef: { lessonId: word.lessonId, entryId: `q${word.questionNumber}` },
        payload: { translation: word.meaning || undefined, contextSentence: word.context ?? undefined, lessonTitle: word.lessonTitle ?? undefined },
      },
    },
  });
}
