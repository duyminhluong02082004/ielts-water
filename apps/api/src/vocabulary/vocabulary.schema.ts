import { z } from "zod";

/**
 * Wire schemas for the vocabulary endpoints. Strict, per PLAT-02 §4.3:
 * unrecognized request fields are rejected, never silently ignored.
 *
 * These will move to `packages/contracts` when PLAT-01 Stage 3 creates it —
 * at the first endpoint a client actually calls, which is VOC-04. They live
 * here until then rather than in a package with one consumer, exactly as
 * PLAT-01 §6 says.
 */

export const TERM_MAX_LENGTH = 200;
export const NOTE_MAX_LENGTH = 2000;
export const PAYLOAD_MAX_BYTES = 4000;

export const VOCABULARY_STATUSES = ["NEW", "LEARNING", "KNOWN", "HIDDEN"] as const;
const SKILLS = ["READING", "LISTENING", "WRITING", "SPEAKING"] as const;
// Three, not two — see the enum comment in prisma/schema.prisma. VOC-08
// already persists quick_translate as its own kind on the client.
const SOURCE_KINDS = ["TEACHER_LEXICON", "MANUAL_SELECTION", "QUICK_TRANSLATE"] as const;
const REVIEW_MODES = ["QUICK_RECALL", "MULTIPLE_CHOICE", "MATCHING", "TYPING", "CLOZE"] as const;
const REVIEW_RESULTS = ["CORRECT", "WRONG", "FORGOT", "EASY"] as const;

/**
 * The skill-owned location payload (VOC-03 invariants 5 and 8). Deliberately
 * unshaped here: Reading's paragraphId/offsets are Reading's business, and
 * BE-02 stores it as opaque Json. Bounded by size only, so one client cannot
 * use it as unbounded storage.
 */
const ProvenancePayloadSchema = z
  .record(z.string(), z.unknown())
  .refine((value) => Buffer.byteLength(JSON.stringify(value), "utf8") <= PAYLOAD_MAX_BYTES, {
    message: `payload must serialise to at most ${PAYLOAD_MAX_BYTES} bytes`,
  });

/**
 * PLAT-02 §3.2's contentRef, made concrete for vocabulary: authored slugs that
 * point at Git-authored content. `lessonId` is required — a provenance record
 * with no lesson cannot be resolved back to anything.
 */
const ContentRefSchema = z
  .object({
    lessonId: z.string().trim().min(1).max(200),
    entryId: z.string().trim().min(1).max(200).optional(),
  })
  .strict();

const ProvenanceSchema = z
  .object({
    skill: z.enum(SKILLS),
    sourceKind: z.enum(SOURCE_KINDS),
    contentRef: ContentRefSchema,
    payload: ProvenancePayloadSchema.optional(),
    encounteredAt: z.iso.datetime().optional(),
  })
  .strict();

export const SaveVocabularyRequestSchema = z
  .object({
    term: z.string().trim().min(1).max(TERM_MAX_LENGTH),
    // Where the learner met it. Required on save: a saved word with no
    // provenance loses the one thing that makes it reviewable in context.
    provenance: ProvenanceSchema,
    note: z.string().trim().max(NOTE_MAX_LENGTH).optional(),
    /**
     * VOC-04 §2 — the caller's own identity for this saved row. Optional:
     * a caller that omits it keeps BE-03's shipped behaviour exactly (one
     * row per normalised term, re-saving adds provenance rather than
     * duplicating). A caller that supplies one — VOC-08's shape — gets what
     * it asked for: two client items that normalise to the same text stay
     * two rows here, never merged, even though they share a
     * `VocabularyItem`. Bounded the same as BE-04's `clientRef`, which
     * plays the identical role for attempts.
     */
    clientItemId: z.string().trim().min(1).max(200).optional(),
  })
  .strict();

export type SaveVocabularyRequest = z.infer<typeof SaveVocabularyRequestSchema>;

export const UpdateSavedVocabularyRequestSchema = z
  .object({
    status: z.enum(VOCABULARY_STATUSES).optional(),
    note: z.string().trim().max(NOTE_MAX_LENGTH).nullable().optional(),
    difficulty: z.number().int().min(1).max(5).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "at least one field must be supplied",
  });

export type UpdateSavedVocabularyRequest = z.infer<typeof UpdateSavedVocabularyRequestSchema>;

/**
 * A review grade. The schedule it produces is computed by the client's
 * scheduler (VOC-02's `reviewScheduler.ts`, which is pure and already
 * exists) and sent here — the server records, it does not re-derive. Moving
 * the algorithm server-side would fork it, and VOC-02's version is the one
 * the learner already sees interval labels from.
 */
export const RecordReviewRequestSchema = z
  .object({
    mode: z.enum(REVIEW_MODES),
    result: z.enum(REVIEW_RESULTS),
    reviewedAt: z.iso.datetime(),
    responseTimeMs: z.number().int().min(0).max(3_600_000).optional(),
    schedule: z
      .object({
        status: z.enum(VOCABULARY_STATUSES),
        difficulty: z.number().int().min(1).max(5),
        nextReviewAt: z.iso.datetime(),
        reviewIntervalDays: z.number().int().min(0).max(365),
      })
      .strict(),
  })
  .strict();

export type RecordReviewRequest = z.infer<typeof RecordReviewRequestSchema>;

export const ListSavedVocabularyQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).optional(),
    cursor: z.string().min(1).optional(),
    status: z.enum(VOCABULARY_STATUSES).optional(),
    // Only words the scheduler considers due now — the query VOC-02's review
    // queue is built around.
    dueOnly: z
      .enum(["true", "false"])
      .transform((value) => value === "true")
      .optional(),
  })
  .strict();

export type ListSavedVocabularyQuery = z.infer<typeof ListSavedVocabularyQuerySchema>;

// --- responses --------------------------------------------------------------
// Bare objects for a single resource, `{ items, nextCursor }` for a
// collection (PLAT-02 §4.1). Timestamps are ISO-8601 UTC strings, not Date —
// serialised explicitly so the wire shape never depends on what a JSON
// serialiser happens to do with a Date.

export type SavedVocabularyResponse = {
  id: string;
  term: string;
  /**
   * VOC-04 §2 — the identity this row was saved under. Never null: the
   * server backfills it from `vocabularyItemId` when a caller does not
   * supply one, so every row — including ones saved before this field
   * existed — has a value here.
   */
  clientItemId: string;
  status: (typeof VOCABULARY_STATUSES)[number];
  difficulty: number;
  note: string | null;
  reviewCount: number;
  correctCount: number;
  wrongCount: number;
  lastReviewedAt: string | null;
  nextReviewAt: string | null;
  reviewIntervalDays: number | null;
  savedAt: string;
  provenance: {
    id: string;
    skill: (typeof SKILLS)[number];
    sourceKind: (typeof SOURCE_KINDS)[number];
    contentRef: { lessonId: string; entryId: string | null };
    payload: unknown;
    encounteredAt: string;
  }[];
};
