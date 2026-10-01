import { z } from "zod";
import { PaginationQuerySchema } from "../common/http/pagination";
import { ACTIVITY_RANGES, isValidTimeZone, type ProgressSkill } from "./progress-rules";

/**
 * Wire types for /api/v1/progress — a read-only aggregate over what each skill
 * already stored in Attempt/AttemptResponse/SpeakingRecording. Nothing here is
 * scored or banded by Progress itself.
 */

export const PROGRESS_SKILLS = ["READING", "LISTENING", "WRITING", "SPEAKING"] as const;

export const ProgressActivityQuerySchema = z
  .object({
    skill: z.enum(PROGRESS_SKILLS).optional(),
    range: z.enum(ACTIVITY_RANGES).default("30d"),
    // The learner's IANA zone ("Asia/Ho_Chi_Minh"), so "today" is their today.
    tz: z
      .string()
      .trim()
      .min(1)
      .max(64)
      .refine(isValidTimeZone, { message: "Unknown time zone" })
      .default("UTC"),
  })
  .strict();

export type ProgressActivityQuery = z.infer<typeof ProgressActivityQuerySchema>;

export const ProgressStreakQuerySchema = z
  .object({
    tz: z.string().trim().min(1).max(64).refine(isValidTimeZone, { message: "Unknown time zone" }).default("UTC"),
  })
  .strict();

export type ProgressStreakQuery = z.infer<typeof ProgressStreakQuerySchema>;

export type ProgressStreakResource = {
  timeZone: string;
  // Consecutive study days up to today (or yesterday, while today is open).
  currentStreak: number;
  longestStreak: number;
  activeToday: boolean;
  lastActiveDate: string | null;
  today: { date: string; activities: number; studySeconds: number };
  // The last 7 days, oldest first, for a week-at-a-glance strip.
  week: { date: string; activities: number; studySeconds: number }[];
};

export const ProgressHistoryQuerySchema = PaginationQuerySchema.extend({
  skill: z.enum(PROGRESS_SKILLS).optional(),
}).strict();

export type ProgressHistoryQuery = z.infer<typeof ProgressHistoryQuerySchema>;

// --- resources --------------------------------------------------------------

export type LatestListeningResult = {
  attemptId: string;
  lessonId: string;
  title: string;
  section: number | null;
  score: number;
  maxScore: number;
  submittedAt: string;
};

export type ProgressOverviewResource = {
  overall: {
    completedActivities: number;
    totalActivities: number;
    percentage: number;
    studyTimeSeconds: number;
    // Only Listening has questions with right answers among the stored skills.
    questionsAnswered: number;
    accuracy: number | null;
    accuracySkills: ProgressSkill[];
    // Skills whose totals are part of completed/total above.
    includedSkills: ProgressSkill[];
    // Skills that keep no results on the server yet (Reading: attempts are
    // browser-only until RD-01).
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
      latest: LatestListeningResult | null;
      best: LatestListeningResult | null;
      // The band Listening itself stored at submit (full tests only).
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

export type ProgressActivityResource = {
  range: (typeof ACTIVITY_RANGES)[number];
  timeZone: string;
  granularity: "day" | "month";
  buckets: {
    key: string;
    total: number;
    bySkill: Record<ProgressSkill, number>;
    studySeconds: number;
  }[];
  totals: { activities: number; studySeconds: number };
};

export type ProgressHistoryItemResource = {
  attemptId: string;
  skill: ProgressSkill;
  lessonId: string;
  // Null when the content no longer exists, or for Reading (titled on the web).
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
