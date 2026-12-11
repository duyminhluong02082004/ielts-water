import { z } from "zod";
import { MAX_PAGE_SIZE } from "../common/http/pagination";
import { isValidTargetBand, type TypeBreakdownRow } from "./placement.rules";

/** Wire types for /api/v1/learner/* and /api/v1/placement/* (PLAN-01). */

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** A calendar day, "YYYY-MM-DD": from yesterday (time zones) to five years ahead. */
export function isPlausibleExamDate(value: string, now: Date = new Date()): boolean {
  if (!DATE_ONLY.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return false;
  const day = 24 * 60 * 60 * 1000;
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return date.getTime() >= today - day && date.getTime() <= today + 5 * 366 * day;
}

export const PutGoalSchema = z
  .object({
    targetBand: z.number().refine(isValidTargetBand, { message: "Target band must be 4.0 to 9.0 in steps of 0.5" }),
    examDate: z
      .string()
      .refine((value) => isPlausibleExamDate(value), { message: "Exam date must be a real date from today to five years ahead (YYYY-MM-DD)" })
      .nullable()
      .optional(),
    weeklyHours: z.number().int().min(1).max(40),
  })
  .strict();
export type PutGoal = z.infer<typeof PutGoalSchema>;

// Answers are keyed by question number. Bounded so the body cannot be used to store arbitrary data.
const AnswersSchema = z
  .record(z.string().regex(/^\d{1,3}$/), z.string().max(200))
  .refine((answers) => Object.keys(answers).length <= 60, { message: "Too many answers" });

export const SubmitPlacementSchema = z
  .object({
    readingAnswers: AnswersSchema,
    listeningAnswers: AnswersSchema,
    durationSeconds: z.number().int().min(0).max(4 * 60 * 60).optional(),
  })
  .strict();
export type SubmitPlacement = z.infer<typeof SubmitPlacementSchema>;

export const ListPlacementResultsQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(Math.min(20, MAX_PAGE_SIZE)).optional(),
    cursor: z.string().min(1).optional(),
  })
  .strict();
export type ListPlacementResultsQuery = z.infer<typeof ListPlacementResultsQuerySchema>;

// --- resources --------------------------------------------------------------

export type GoalResource = {
  targetBand: number;
  examDate: string | null;
  weeklyHours: number;
  updatedAt: string;
};

export type PlacementReadingQuestion = {
  questionNumber: number;
  questionType: string;
  questionText: string;
  /** The group's instruction line ("Complete the sentences below."). */
  instruction: string;
  /** Choices for a pick-one question; empty for a typed answer. */
  options: string[];
  /** For a typed answer, the word limit in Vietnamese; null otherwise. */
  answerHint: string | null;
};

export type PlacementListeningQuestion = {
  questionNumber: number;
  questionType: string;
  kind: "options" | "blank";
  prompt: string;
  options: { key: string; label: string }[];
};

/** The test as the learner sits it: never any answer key. */
export type PlacementTestResource = {
  reading: {
    title: string;
    timeLimitMinutes: number;
    paragraphs: { label: string; text: string }[];
    questions: PlacementReadingQuestion[];
  };
  listening: {
    title: string;
    sectionNumber: number;
    audioUrl: string | null;
    /** Only when there is no recorded audio: the browser reads it aloud. */
    script: { speaker?: string; text: string }[];
    questions: PlacementListeningQuestion[];
  };
  estimatedMinutes: number;
};

export type PlacementSectionResult = {
  lessonSlug: string;
  correct: number;
  total: number;
  /** Estimated from a short sample, not an IELTS result. */
  band: number;
  questions: { questionNumber: number; questionType: string; correct: boolean }[];
};

export type PlacementResultResource = {
  id: string;
  takenAt: string;
  durationSeconds: number | null;
  reading: PlacementSectionResult;
  listening: PlacementSectionResult;
  overallBand: number;
  byType: TypeBreakdownRow[];
};

export type LearnerSummaryResource = {
  goal: GoalResource | null;
  latestPlacement: PlacementResultResource | null;
  /** target - baseline overall (band points to cover); null without both a goal and a placement. */
  gapToGoal: number | null;
  /** PLAN-01b: true for a LEARNER who has never submitted the entry test; staff roles are never gated. */
  placementRequired: boolean;
  /** PLAN-03: may the learner take the entry test again now, and if not, from when. Always available to staff roles. */
  placementRetake: { availableNow: boolean; nextAvailableAt: string | null; cooldownDays: number };
};
