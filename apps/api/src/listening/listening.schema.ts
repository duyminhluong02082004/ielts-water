import { z } from "zod";
import { PaginationQuerySchema } from "../common/http/pagination";

/**
 * Wire schemas/types for /api/v1/listening. Content-only — the attempt/
 * progress side of Listening reuses the existing, skill-agnostic
 * /api/v1/attempts contract (attempts.schema.ts) with skill: "LISTENING";
 * nothing here duplicates it.
 *
 * Strict on every request schema, per PLAT-02 §4.3.
 */

export const QUESTION_TYPES = [
  "MULTIPLE_CHOICE",
  "FORM_COMPLETION",
  "NOTE_COMPLETION",
  "TABLE_COMPLETION",
  "SENTENCE_COMPLETION",
  "SUMMARY_COMPLETION",
  "MATCHING",
  "MAP_LABELLING",
] as const;

export const ListListeningTestsQuerySchema = PaginationQuerySchema.extend({
  topic: z.string().trim().min(1).max(200).optional(),
  difficulty: z.string().trim().min(1).max(200).optional(),
  questionType: z.enum(QUESTION_TYPES).optional(),
}).strict();

export type ListListeningTestsQuery = z.infer<typeof ListListeningTestsQuerySchema>;

// --- response resources -------------------------------------------------
// Bare objects for a single resource, `{ items, nextCursor }` for a
// collection (PLAT-02 §4.1) — same convention as attempts/vocabulary.

export type ListeningTestSummaryResource = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  topic: string;
  difficulty: string;
  estimatedBand: number | null;
  durationMinutes: number;
  sectionCount: number;
  questionCount: number;
};

export type ListeningTranscriptSegmentResource = {
  id: string;
  order: number;
  speaker: string | null;
  text: string;
  startTime: number;
  endTime: number;
};

export type ListeningQuestionResource = {
  id: string;
  questionNumber: number;
  questionType: (typeof QUESTION_TYPES)[number];
  questionText: string;
  // Opaque on the wire on purpose — see schema.prisma's module doc on
  // ListeningQuestion.payload. The web adapter gives this a typed shape.
  payload: unknown;
  correctAnswer: string;
  acceptedAnswers: string[];
  explanation: string;
  difficulty: string | null;
  skill: string | null;
  keywords: string[];
};

export type ListeningSectionResource = {
  id: string;
  sectionNumber: number;
  title: string | null;
  description: string | null;
  audioUrl: string | null;
  script: unknown;
  questions: ListeningQuestionResource[];
  transcript: ListeningTranscriptSegmentResource[];
};

export type ListeningVocabularyEntryResource = {
  id: string;
  slug: string;
  term: string;
  ipa: string | null;
  meaning: string;
  example: string | null;
  audioUrl: string | null;
  timestampSeconds: number | null;
  sectionId: string | null;
};

export type ListeningTestResource = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  topic: string;
  difficulty: string;
  estimatedBand: number | null;
  durationMinutes: number;
  sourceType: string;
  source: string;
  sections: ListeningSectionResource[];
  vocabulary: ListeningVocabularyEntryResource[];
};

export type ListeningQuestionWithSectionResource = ListeningQuestionResource & {
  sectionNumber: number;
};

export type ListeningSectionTranscriptResource = {
  sectionNumber: number;
  title: string | null;
  segments: ListeningTranscriptSegmentResource[];
};

export type ListeningProgressResource = {
  testsCompleted: number;
  averageScore: number | null;
  averageMaxScore: number | null;
  averageBand: number | null;
  recentAttempts: {
    attemptId: string;
    lessonId: string;
    submittedAt: string | null;
    score: number | null;
    maxScore: number | null;
    bandEstimate: number | null;
  }[];
};
