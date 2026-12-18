import { z } from "zod";
import { isValidTimeZone } from "../progress/progress-rules";

/** Wire types for GET /api/v1/learner/plan (PLAN-02). No user or attempt ids anywhere in the response. */

export const StudyPlanQuerySchema = z
  .object({
    tz: z.string().trim().min(1).max(64).refine(isValidTimeZone, { message: "Unknown time zone" }).default("UTC"),
  })
  .strict();
export type StudyPlanQuery = z.infer<typeof StudyPlanQuerySchema>;

export type PlanSkill = "READING" | "LISTENING" | "WRITING" | "SPEAKING";
export type PlanPhase = "NO_BASELINE" | "BUILD" | "SPRINT" | "MAINTAIN";
export type PlanItemKind = "PLACEMENT" | "QUESTION_TYPE" | "SKILL" | "FULL_TEST";
export type PlanItemSource = "INSIGHTS" | "PLACEMENT" | "BALANCE";

export type PlanItemResource = {
  /** Stable within a week; a React key, not an identifier of anything stored. */
  key: string;
  kind: PlanItemKind;
  skill: PlanSkill | null;
  questionType: string | null;
  source: PlanItemSource;
  evidence: { correct: number; answered: number; accuracy: number } | null;
  /** How many sessions (attempts) this week. */
  target: number;
  done: number;
  completed: boolean;
  /** Estimated minutes for the whole item. */
  minutes: number;
  href: string;
  lessonTitle: string | null;
  sectionNumber?: number;
  /** PLAN-04 (Reading/Listening items only, otherwise null): share of the questions to get right per exercise, 0..1. An estimate. */
  targetAccuracy: number | null;
  /** The (half) band the target accuracy is for: this week's milestone, or the goal band. */
  targetBand: number | null;
  /** Best score/maxScore this week among the attempts counted for this item; null when there is none. */
  bestAccuracy: number | null;
  metTarget: boolean | null;
};

/** One point of the weekly band path (PLAN-04): `weekStart` is a Monday, except the last point which is the end date. */
export type MilestonePoint = { weekStart: string; band: number };

export type StudyPlanResource = {
  status: "READY" | "NO_GOAL";
  timeZone: string;
  weekStart: string;
  weekEnd: string;
  goal: { targetBand: number; examDate: string | null; weeklyHours: number } | null;
  baseline: { source: "PLACEMENT"; overallBand: number; readingBand: number; listeningBand: number; takenAt: string } | null;
  gapToGoal: number | null;
  pace: { phase: PlanPhase; weeksLeft: number | null; suggestedWeeklyHours: number | null; enoughTime: boolean | null } | null;
  /** PLAN-04: this week on the path to the goal band (estimate); null when there is no path. */
  milestone: { weekIndex: number; totalWeeks: number; band: number } | null;
  minutesPlanned: number;
  items: PlanItemResource[];
  completedItems: number;
  totalItems: number;
};

// --- GET /api/v1/learner/band-progress (PLAN-03) -------------------------------------
// No user, attempt or result ids and no lesson slugs anywhere in the response (a lesson title is fine).

export type BandProgressSnapshot = { date: string; overallBand: number; readingBand: number; listeningBand: number };

export type BandProgressPoint =
  | { date: string; source: "PLACEMENT"; overallBand: number; readingBand: number; listeningBand: number }
  | { date: string; source: "FULL_TEST"; skill: "READING" | "LISTENING"; band: number; correct: number; total: number; title: string };

export type BandProgressEta = {
  /** Band points still to cover (> 0). */
  gap: number;
  hoursNeeded: number;
  weeksAtCurrentHours: number;
  /** More than two years at the current pace: no date is given. */
  beyondHorizon: boolean;
  /** YYYY-MM-DD in the learner's zone; null when beyondHorizon. */
  estimatedReachDate: string | null;
  /** Null without an exam date, or when the exam date has passed. */
  weeksLeft: number | null;
  examPassed: boolean;
  onTrack: boolean | null;
  /** Only when behind schedule for an upcoming exam. */
  suggestedWeeklyHours: number | null;
  exceedsMaxHours: boolean | null;
  /** The most hours a week the plan will ask for (the cap behind exceedsMaxHours). */
  maxWeeklyHours: number;
};

export type BandProgressTrend = {
  sittings: number;
  spanWeeks: number;
  direction: "UP" | "FLAT" | "DOWN";
  bandsPerMonth: number;
  weeksToTarget: number | null;
};

export type BandProgressDaily = { day: string; reading: number | null; listening: number | null; readingAttempts: number; listeningAttempts: number };

export type BandProgressProjection = {
  /** The exam date (YYYY-MM-DD). */
  atExamDate: string;
  /** Estimated band at the exam when the learner studies the planned weekly hours. */
  byPlanBand: number;
  reachesTarget: boolean;
  /** Extra hours a week needed to reach the target; null when the plan already reaches it. */
  hoursShortfallPerWeek: number | null;
  /** Estimated band at the exam if the entry-test trend continues; null without a trend. */
  byTrendBand: number | null;
};

export type BandProgressResource = {
  status: "NO_GOAL" | "NO_BASELINE" | "REACHED" | "ESTIMATE";
  timeZone: string;
  goal: { targetBand: number; examDate: string | null; weeklyHours: number } | null;
  baseline: BandProgressSnapshot | null;
  current: BandProgressSnapshot | null;
  points: BandProgressPoint[];
  eta: BandProgressEta | null;
  trend: BandProgressTrend | null;
  /** PLAN-04: weekly band path from the baseline to the goal band at the exam (or estimated) date; empty when none. */
  milestones: MilestonePoint[];
  /** PLAN-04: last 30 days in the learner's zone, every day present. Accuracy, never a band. */
  daily: BandProgressDaily[];
  dailyTarget: { reading: number | null; listening: number | null };
  projection: BandProgressProjection | null;
  retake: { availableNow: boolean; nextAvailableAt: string | null; cooldownDays: number };
};

/** Same query as the plan: an optional IANA time zone, nothing else. */
export const BandProgressQuerySchema = StudyPlanQuerySchema;
export type BandProgressQuery = StudyPlanQuery;
