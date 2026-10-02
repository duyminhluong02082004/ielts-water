import { getApiBaseUrl } from "./apiConfig";

/**
 * Browser client for /api/v1/progress — the signed-in learner's own
 * cross-skill progress, aggregated on the server from what each skill stored.
 */

export type ProgressSkill = "READING" | "LISTENING" | "WRITING" | "SPEAKING";
export type ActivityRange = "7d" | "30d" | "90d" | "all";

export type ListeningResult = {
  attemptId: string;
  lessonId: string;
  title: string;
  section: number | null;
  score: number;
  maxScore: number;
  submittedAt: string;
};

export type ProgressOverview = {
  overall: {
    completedActivities: number;
    totalActivities: number;
    percentage: number;
    studyTimeSeconds: number;
    questionsAnswered: number;
    accuracy: number | null;
    accuracySkills: ProgressSkill[];
    includedSkills: ProgressSkill[];
    notStoredSkills: ProgressSkill[];
    firstActivityAt: string | null;
    lastActivityAt: string | null;
  };
  skills: {
    reading: {
      stored: boolean;
      completedLessons: number;
      totalLessons: number;
      percentage: number;
      submissions: number;
      accuracy: number | null;
      lastActivityAt: string | null;
    };
    listening: {
      completedTests: number;
      totalTests: number;
      percentage: number;
      sectionPractices: number;
      submissions: number;
      questionsAnswered: number;
      accuracy: number | null;
      latest: ListeningResult | null;
      best: ListeningResult | null;
      bestBandEstimate: number | null;
      lastActivityAt: string | null;
    };
    writing: {
      completedTasks: number;
      totalTasks: number;
      percentage: number;
      submissions: number;
      totalWords: number;
      averageWords: number | null;
      latest: { attemptId: string; lessonId: string; title: string; task: number; wordCount: number; submittedAt: string } | null;
      lastActivityAt: string | null;
    };
    speaking: {
      completedTopics: number;
      totalTopics: number;
      completedMockTests: number;
      totalMockTests: number;
      percentage: number;
      byPart: Record<"1" | "2" | "3", { completed: number; total: number }>;
      sessions: number;
      totalSpeakingSeconds: number;
      averageSessionSeconds: number | null;
      lastActivityAt: string | null;
    };
  };
};

export type ProgressActivity = {
  range: ActivityRange;
  timeZone: string;
  granularity: "day" | "month";
  buckets: { key: string; total: number; bySkill: Record<ProgressSkill, number>; studySeconds: number }[];
  totals: { activities: number; studySeconds: number };
};

export type ProgressHistoryItem = {
  attemptId: string;
  skill: ProgressSkill;
  lessonId: string;
  title: string | null;
  kind: "FULL_TEST" | "SECTION" | "TASK" | "PART" | "MOCK_TEST" | "LESSON" | null;
  section: number | null;
  task: number | null;
  part: number | null;
  mode: string;
  submittedAt: string;
  timeSpentSeconds: number | null;
  score: number | null;
  maxScore: number | null;
  accuracy: number | null;
  bandEstimate: number | null;
  questionsAnswered: number | null;
  wordCount: number | null;
  recordingCount: number | null;
  speakingSeconds: number | null;
};

export type ProgressFailure = { kind: "not_authenticated" } | { kind: "network" } | { kind: "unexpected"; status: number };
export type ProgressResult<T> = { ok: true; data: T } | { ok: false; failure: ProgressFailure };

async function getJson<T>(path: string): Promise<ProgressResult<T>> {
  let response: Response;
  try {
    response = await fetch(`${getApiBaseUrl()}/api/v1${path}`, { credentials: "include" });
  } catch {
    return { ok: false, failure: { kind: "network" } };
  }
  if (response.status === 401) return { ok: false, failure: { kind: "not_authenticated" } };
  if (!response.ok) return { ok: false, failure: { kind: "unexpected", status: response.status } };
  return { ok: true, data: (await response.json()) as T };
}

export function getProgressOverview(): Promise<ProgressResult<ProgressOverview>> {
  return getJson<ProgressOverview>("/progress");
}

export function getProgressActivity(input: {
  range: ActivityRange;
  skill?: ProgressSkill;
  timeZone: string;
}): Promise<ProgressResult<ProgressActivity>> {
  const params = new URLSearchParams({ range: input.range, tz: input.timeZone });
  if (input.skill) params.set("skill", input.skill);
  return getJson<ProgressActivity>(`/progress/activity?${params.toString()}`);
}

export type ProgressStreak = {
  timeZone: string;
  currentStreak: number;
  longestStreak: number;
  activeToday: boolean;
  lastActiveDate: string | null;
  today: { date: string; activities: number; studySeconds: number };
  week: { date: string; activities: number; studySeconds: number }[];
};

export function getProgressStreak(timeZone: string): Promise<ProgressResult<ProgressStreak>> {
  return getJson<ProgressStreak>(`/progress/streak?tz=${encodeURIComponent(timeZone)}`);
}

export function getProgressHistory(input: {
  skill?: ProgressSkill;
  cursor?: string;
  limit?: number;
}): Promise<ProgressResult<{ items: ProgressHistoryItem[]; nextCursor: string | null }>> {
  const params = new URLSearchParams();
  if (input.skill) params.set("skill", input.skill);
  if (input.cursor) params.set("cursor", input.cursor);
  if (input.limit) params.set("limit", String(input.limit));
  return getJson(`/progress/history?${params.toString()}`);
}

// --- PROG-03: the mistake profile ----------------------------------------------

export type TypeAccuracy = { type: string; answered: number; correct: number; accuracy: number; judged: boolean; weak: boolean };
export type WritingCriterionKey = "task" | "coherence" | "lexical" | "grammar";
export type SpeakingCriterionKey = "fluency" | "lexical" | "grammar";

export type MistakeRecommendation =
  | { kind: "question-type"; skill: "READING" | "LISTENING"; type: string; accuracy: number; answered: number }
  | { kind: "confusion"; expected: string; chosen: string; count: number }
  | { kind: "writing-issue"; issue: string; count: number; essays: number }
  | { kind: "writing-criterion"; criterion: WritingCriterionKey; band: number }
  | { kind: "pronunciation"; words: string[] };

export type MistakeProfile = {
  reading: { answered: number; accuracy: number | null; byType: TypeAccuracy[]; confusions: { expected: string; chosen: string; count: number }[] };
  listening: { answered: number; accuracy: number | null; byType: TypeAccuracy[] };
  writing: {
    essays: number;
    averages: Record<WritingCriterionKey, number | null>;
    weakest: WritingCriterionKey | null;
    correctionTypes: { type: string; count: number }[];
    recurringIssues: { issue: string; type: string; count: number; essays: number; example: { original: string; correction: string } }[];
  };
  speaking: {
    sessions: number;
    averages: Record<SpeakingCriterionKey, number | null>;
    weakest: SpeakingCriterionKey | null;
    wordsScored: number;
    mispronounced: { word: string; count: number }[];
  };
  recommendations: MistakeRecommendation[];
};

export function getMistakeProfile(): Promise<ProgressResult<MistakeProfile>> {
  return getJson<MistakeProfile>("/progress/insights");
}
