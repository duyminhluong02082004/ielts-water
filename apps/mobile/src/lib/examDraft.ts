import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * MOB-13 — the timed exams keep the sitting on the phone as it goes, so an
 * app restart (or a call, or a crash) does not lose it. The clock is a
 * deadline (start time + the time allowed), not a counter, so time keeps
 * running while the app is closed — as it would in the exam room.
 */
export type ExamDraft = {
  v: 1;
  /** Epoch ms the sitting began. */
  startedAt: number;
  /** The app's own id for this sitting, so a retried save returns the same attempt. */
  clientRef: string;
  /** Question key (Reading: question id; Listening: question number) → answer. */
  answers: Record<string, string>;
  flagged: number[];
  /** Listening: the line the recording had reached, and whether it has been heard to the end. */
  audioLine?: number;
  audioDone?: boolean;
  /** Handed in but not yet saved to the account: a resume re-submits this sitting instead of reopening it. */
  submitted?: boolean;
  /** Reading: the server's marking of a handed-in sitting, so a resume only retries the save (never re-marks or reopens). */
  check?: unknown;
};

const key = (skill: "reading" | "listening", slug: string) => `ielts-water:exam-draft:${skill}:${slug}`;

export async function loadExamDraft(skill: "reading" | "listening", slug: string): Promise<ExamDraft | null> {
  try {
    const raw = await AsyncStorage.getItem(key(skill, slug));
    if (!raw) return null;
    const draft = JSON.parse(raw) as ExamDraft;
    if (draft?.v !== 1 || typeof draft.startedAt !== "number" || typeof draft.clientRef !== "string") return null;
    return { ...draft, answers: draft.answers ?? {}, flagged: Array.isArray(draft.flagged) ? draft.flagged : [] };
  } catch {
    return null;
  }
}

export async function saveExamDraft(skill: "reading" | "listening", slug: string, draft: ExamDraft): Promise<void> {
  try {
    await AsyncStorage.setItem(key(skill, slug), JSON.stringify(draft));
  } catch {
    // A full disk must not break the exam; the sitting just is not kept.
  }
}

export async function clearExamDraft(skill: "reading" | "listening", slug: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(key(skill, slug));
  } catch {
    // Nothing to do.
  }
}

/** The clock, behind a function so components read it in handlers only. */
export const nowMs = () => Date.now();

export const toAnswerMap = (stored: Record<string, string>): Record<number, string> =>
  Object.fromEntries(Object.entries(stored).map(([id, answer]) => [Number(id), answer]));
