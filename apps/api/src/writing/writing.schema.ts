import { z } from "zod";
import { PaginationQuerySchema } from "../common/http/pagination";

/**
 * Wire schemas/types for /api/v1/writing. Content-only — the attempt/
 * progress side of Writing reuses the existing, skill-agnostic
 * /api/v1/attempts contract (attempts.schema.ts) with skill: "WRITING" and
 * one AttemptResponse of responseType: "ESSAY" (WRT-01 §7); nothing here
 * duplicates it.
 */

export const WRITING_DIFFICULTIES = ["EASY", "MEDIUM", "HARD"] as const;

export const ListWritingTasksQuerySchema = PaginationQuerySchema.extend({
  task: z.coerce.number().int().min(1).max(2).optional(),
  topic: z.string().trim().min(1).max(200).optional(),
  difficulty: z.enum(WRITING_DIFFICULTIES).optional(),
  category: z.string().trim().min(1).max(200).optional(),
}).strict();

export type ListWritingTasksQuery = z.infer<typeof ListWritingTasksQuerySchema>;

// --- response resources -------------------------------------------------

export type WritingTaskSummaryResource = {
  id: string;
  slug: string;
  title: string;
  task: number;
  category: string;
  variant: string | null;
  topic: string;
  difficulty: string;
  estimatedBand: string;
  // Short enough (a sentence or two) to send in the list view directly,
  // avoiding an N+1 fetch of the full task just to show a preview — unlike
  // Listening's transcript/questions, this is not heavy data.
  promptText: string;
  minimumWords: number;
  recommendedMinutes: number;
};

export type WritingTaskResource = {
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
  instruction: string;
  minimumWords: number;
  recommendedMinutes: number;
  chart: unknown;
  requirements: string[];
  outline: string[];
  keyIdeas: string[];
  keyFeatures: string[];
  // Raw CNT-01 provenance fields — the frontend derives the displayed
  // "source" line with the existing formatProvenance() (data/
  // contentProvenance.ts), rather than this endpoint duplicating that
  // formatting logic.
  origin: string;
  author: string;
  sourceTitle: string | null;
  sourceUrl: string | null;
  licence: string | null;
};

export type WritingProgressResource = {
  totalSubmitted: number;
  task1Completed: number;
  task2Completed: number;
  averageWordCount: number | null;
  averageTimeSpentSeconds: number | null;
  recentSubmissions: {
    attemptId: string;
    lessonId: string;
    submittedAt: string | null;
    score: number | null;
    maxScore: number | null;
  }[];
};
