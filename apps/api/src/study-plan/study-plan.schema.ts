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
};

export type StudyPlanResource = {
  status: "READY" | "NO_GOAL";
  timeZone: string;
  weekStart: string;
  weekEnd: string;
  goal: { targetBand: number; examDate: string | null; weeklyHours: number } | null;
  baseline: { source: "PLACEMENT"; overallBand: number; readingBand: number; listeningBand: number; takenAt: string } | null;
  gapToGoal: number | null;
  pace: { phase: PlanPhase; weeksLeft: number | null; suggestedWeeklyHours: number | null; enoughTime: boolean | null } | null;
  minutesPlanned: number;
  items: PlanItemResource[];
  completedItems: number;
  totalItems: number;
};
