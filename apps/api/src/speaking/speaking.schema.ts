import { z } from "zod";
import { PaginationQuerySchema } from "../common/http/pagination";

/**
 * Wire schemas/types for /api/v1/speaking. A session is the generic Attempt
 * (skill: "SPEAKING") created/autosaved/submitted through /api/v1/attempts —
 * nothing here duplicates that. What is Speaking-specific: the question bank,
 * the recordings (binary audio in object storage), and the self-review.
 */

export const SPEAKING_DIFFICULTIES = ["EASY", "MEDIUM", "HARD"] as const;
export const SELF_RATING_VALUES = ["POOR", "FAIR", "GOOD", "VERY_GOOD"] as const;
export const SELF_RATING_DIMENSIONS = [
  "fluency",
  "vocabulary",
  "grammar",
  "pronunciation",
  "confidence",
] as const;

// Lesson-id prefixes (Attempt.lessonId), the same convention Writing uses to
// tell Task 1 from Task 2 without a column of its own.
export const SPEAKING_LESSON_PREFIX = {
  part1: "spk-p1-",
  part2: "spk-p2-",
  part3: "spk-p3-",
  mock: "spk-mock-",
  // AI-05: a mock test taken with the AI examiner — spk-live-01 is spk-mock-01.
  live: "spk-live-",
} as const;

/** spk-mock-01 → spk-live-01: the lesson id of that test taken with the AI examiner. */
export function liveLessonIdFor(mockSlug: string): string {
  return SPEAKING_LESSON_PREFIX.live + mockSlug.slice(SPEAKING_LESSON_PREFIX.mock.length);
}

/** The mock test a lesson id is built from: spk-live-01 → spk-mock-01; anything else unchanged. */
export function mockSlugForLesson(lessonId: string): string {
  return lessonId.startsWith(SPEAKING_LESSON_PREFIX.live)
    ? SPEAKING_LESSON_PREFIX.mock + lessonId.slice(SPEAKING_LESSON_PREFIX.live.length)
    : lessonId;
}

// --- recordings -------------------------------------------------------------

export const MAX_RECORDING_BYTES = 10 * 1024 * 1024;
// Longest single answer the product asks for is Part 2's 2:00; the margin
// covers encoder rounding, not a longer answer.
export const MAX_RECORDING_MS = 150_000;
export const MIN_RECORDING_MS = 1_000;
export const PLAYBACK_URL_TTL_SECONDS = 600;

// Base MIME types only — the browser sends "audio/webm;codecs=opus" and the
// parameters are stripped before this check. Chrome/Firefox record webm/ogg,
// Safari records mp4.
export const RECORDING_MIME_EXTENSIONS: Record<string, string> = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
};

// Multipart text fields arrive as strings, hence the coercion.
export const UploadRecordingFieldsSchema = z
  .object({
    attemptId: z.uuid(),
    questionKey: z.string().trim().min(1).max(200),
    durationMs: z.coerce.number().int().min(MIN_RECORDING_MS).max(MAX_RECORDING_MS),
    startedAt: z.iso.datetime(),
    completedAt: z.iso.datetime(),
  })
  .strict();

export type UploadRecordingFields = z.infer<typeof UploadRecordingFieldsSchema>;

export const ListRecordingsQuerySchema = z.object({ attemptId: z.uuid() }).strict();
export type ListRecordingsQuery = z.infer<typeof ListRecordingsQuerySchema>;

// --- self-review ------------------------------------------------------------

const RatingSchema = z.enum(SELF_RATING_VALUES);

export const SelfReviewRatingsSchema = z
  .object({
    fluency: RatingSchema,
    vocabulary: RatingSchema,
    grammar: RatingSchema,
    pronunciation: RatingSchema,
    confidence: RatingSchema,
  })
  .strict();

export type SelfReviewRatings = z.infer<typeof SelfReviewRatingsSchema>;

export const SaveSelfReviewRequestSchema = z
  .object({
    attemptId: z.uuid(),
    ratings: SelfReviewRatingsSchema,
    notes: z.string().trim().max(2000).nullable().optional(),
  })
  .strict();

export type SaveSelfReviewRequest = z.infer<typeof SaveSelfReviewRequestSchema>;

// --- content queries --------------------------------------------------------

export const ListSpeakingTopicsQuerySchema = PaginationQuerySchema.extend({
  part: z.coerce.number().int().min(1).max(3).optional(),
  category: z.string().trim().min(1).max(100).optional(),
  difficulty: z.enum(SPEAKING_DIFFICULTIES).optional(),
  band: z.string().trim().min(1).max(20).optional(),
}).strict();

export type ListSpeakingTopicsQuery = z.infer<typeof ListSpeakingTopicsQuerySchema>;

// --- response resources -----------------------------------------------------

export type SpeakingVocabularyResource = {
  word: string;
  ipa: string;
  meaning: string;
  example: string;
  partOfSpeech: string;
  difficulty: string;
};

export type SpeakingQuestionResource = {
  key: string;
  order: number;
  part: number;
  questionType: "SHORT_ANSWER" | "CUE_CARD" | "DISCUSSION";
  questionText: string;
  cueCardPoints: string[];
  cueCardClosing: string | null;
  followUpQuestions: string[];
  discussionFocus: string | null;
  difficulty: string;
  estimatedBand: string;
  recommendedSeconds: number;
  preparationSeconds: number | null;
  // { text: string }[] — opaque here, typed on the web adapter.
  sampleAnswer: unknown;
  vocabulary: SpeakingVocabularyResource[];
};

export type SpeakingTopicSummaryResource = {
  id: string;
  slug: string;
  part: number;
  title: string;
  category: string;
  difficulty: string;
  estimatedBand: string;
  description: string;
  relatedTopicSlug: string | null;
  questionCount: number;
  // The first question (Part 1/3) or the cue card's main line (Part 2), so a
  // list card can show a preview without fetching every topic in full.
  preview: string;
};

export type SpeakingTopicResource = SpeakingTopicSummaryResource & {
  usefulExpressions: string[];
  questions: SpeakingQuestionResource[];
  // Raw CNT-01 provenance — the web derives the displayed line with
  // formatProvenance(), as it does for Writing.
  origin: string;
  author: string;
  sourceTitle: string | null;
  sourceUrl: string | null;
  licence: string | null;
};

export type SpeakingMockTestSummaryResource = {
  id: string;
  slug: string;
  title: string;
  difficulty: string;
  estimatedBand: string;
  part1TopicSlugs: string[];
  part2TopicSlug: string;
  part3TopicSlug: string;
};

export type SpeakingMockTestResource = SpeakingMockTestSummaryResource & {
  part1Topics: SpeakingTopicResource[];
  part2Topic: SpeakingTopicResource;
  part3Topic: SpeakingTopicResource;
};

export type SpeakingRecordingResource = {
  id: string;
  attemptId: string;
  questionKey: string;
  mimeType: string;
  fileSize: number;
  durationMs: number;
  startedAt: string;
  completedAt: string;
  createdAt: string;
  // Signed, short-lived, issued only to the owner. Never stored.
  playbackUrl: string;
  playbackUrlExpiresAt: string;
};

export type SelfReviewResource = {
  id: string;
  ratings: SelfReviewRatings;
  notes: string | null;
  updatedAt: string;
};

export type SpeakingSessionResource = {
  attempt: {
    id: string;
    lessonId: string;
    mode: string;
    status: string;
    startedAt: string;
    submittedAt: string | null;
    timeSpentSeconds: number | null;
    draftState: unknown;
  };
  recordings: SpeakingRecordingResource[];
  selfReview: SelfReviewResource | null;
  // AI-05: follow-ups the AI examiner asked (empty for every other session),
  // so the review can show what each follow-up answer was answering.
  examinerTurns: { key: string; parentKey: string; part: number; questionText: string }[];
};

export type SpeakingProgressResource = {
  totalSessions: number;
  practiceSessions: number;
  mockTestsCompleted: number;
  part1Sessions: number;
  part2Sessions: number;
  part3Sessions: number;
  totalRecordings: number;
  averageRecordingSeconds: number | null;
  averageSessionSeconds: number | null;
  recentSessions: {
    attemptId: string;
    lessonId: string;
    submittedAt: string | null;
    timeSpentSeconds: number | null;
    recordingCount: number;
  }[];
};
