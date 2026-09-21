import { z } from "zod";
import { PaginationQuerySchema } from "../common/http/pagination";

/**
 * Wire schemas for the attempt endpoints. Strict, per PLAT-02 §4.3:
 * unrecognized request fields are rejected rather than silently dropped.
 *
 * Like the vocabulary schemas, these move to `packages/contracts` at
 * PLAT-01 Stage 3 — the first time a client actually calls them, which is
 * RD-01/WRT-07 — not before (PLAT-01 §6).
 *
 * A note on the type names below. BE-02 already uses `AttemptResponse` for
 * one *answer* within an attempt, so naming the wire shape of an attempt
 * `AttemptResponse` too would make the word mean two different things in the
 * same file. The wire types are therefore `AttemptResource` and
 * `AttemptAnswerResource`; the JSON *field* is still `responses`, because
 * that is what `LearningAttempt.responses` is called in apps/web and the
 * point of PLAT-02 §4 is that nothing gets renamed at the boundary.
 */

export const SKILLS = ["READING", "LISTENING", "WRITING", "SPEAKING"] as const;
export const LEARNING_MODES = ["EXAM", "PRACTICE", "REVIEW", "STUDY"] as const;
export const ATTEMPT_STATUSES = ["IN_PROGRESS", "SUBMITTED", "ABANDONED"] as const;
export const ANSWER_TYPES = [
  "SELECT",
  "TEXT",
  "CHECKBOX",
  "ESSAY",
  "AUDIO",
  "SPEAKING_TRANSCRIPT",
] as const;

/**
 * An ESSAY answer's `userAnswer` is the essay. WRT-01's Task 2 target is
 * 250+ words and the workspace does not stop a learner writing more, so this
 * bound is about refusing abuse, not about shaping an answer.
 */
export const ANSWER_MAX_LENGTH = 20_000;
export const MAX_ANSWERS_PER_ATTEMPT = 200;

/**
 * `draftState` has to hold whatever the skill is mid-way through: Reading's
 * answers map plus its annotations, or Writing's essay text so far. A 250-word
 * essay is ~1.5 KB, a heavily annotated full Reading test rather more, so the
 * bound is generous — but it exists, because an opaque field with no limit is
 * an invitation to use the attempts table as client storage.
 */
export const DRAFT_STATE_MAX_BYTES = 64_000;
export const SCOPE_CONFIG_MAX_BYTES = 8_000;

function boundedJson(maxBytes: number, label: string) {
  return z
    .record(z.string(), z.unknown())
    .refine((value) => Buffer.byteLength(JSON.stringify(value), "utf8") <= maxBytes, {
      message: `${label} must serialise to at most ${maxBytes} bytes`,
    });
}

/**
 * PLAT-02 §3.2's contentRef. For an attempt the reference is the lesson or
 * prompt slug — `kakapo-demo`, `wrt-t2-opinion-…`. A tuple rather than a bare
 * `lessonId` so `contentVersion` can join it additively when CNT-02 decides
 * what goes in it, without a breaking change to this request shape.
 */
const ContentRefSchema = z
  .object({
    lessonId: z.string().trim().min(1).max(200),
  })
  .strict();

export const StartAttemptRequestSchema = z
  .object({
    skill: z.enum(SKILLS),
    mode: z.enum(LEARNING_MODES),
    contentRef: ContentRefSchema,
    scopeConfig: boundedJson(SCOPE_CONFIG_MAX_BYTES, "scopeConfig").optional(),
    draftState: boundedJson(DRAFT_STATE_MAX_BYTES, "draftState").optional(),
    /**
     * Client-supplied because the attempt began in the browser, possibly
     * before this request could be sent — a learner who starts a test on a
     * train and syncs at the station must not have their attempt stamped with
     * the arrival time. Defaults to now when absent. Which local clock wins
     * when two devices disagree is BE-04's reconciliation question, not this
     * endpoint's.
     */
    startedAt: z.iso.datetime().optional(),
    /**
     * BE-04. An opaque, client-minted reference that makes this call
     * idempotent and gives drafts their uniqueness.
     *
     * The client decides what makes a draft unique — Reading uses
     * (lessonId, attemptMode, scopeId), Writing uses promptId — and sends the
     * result as one string. The server enforces that it is unique per learner
     * without knowing what is in it, which is what keeps skill knowledge out
     * of a schema BE-02 §2.1 deliberately kept skill-agnostic.
     *
     * Optional: BE-03's behaviour (every call creates) is unchanged when it
     * is absent, so nothing that already calls this endpoint has to change.
     */
    clientRef: z.string().trim().min(1).max(200).optional(),
  })
  .strict();

/**
 * Autosave. `status` accepts only `ABANDONED`: an attempt becomes `SUBMITTED`
 * through `POST /attempts/:id/submit` and nowhere else, because submitting is
 * not a field change — it writes answers, stamps a time and clears the draft
 * in one transaction. Letting a PATCH set `SUBMITTED` would offer a way to
 * finish an attempt with no answers attached.
 */
export const UpdateAttemptRequestSchema = z
  .object({
    draftState: boundedJson(DRAFT_STATE_MAX_BYTES, "draftState").nullable().optional(),
    scopeConfig: boundedJson(SCOPE_CONFIG_MAX_BYTES, "scopeConfig").optional(),
    timeSpentSeconds: z.number().int().min(0).max(86_400).optional(),
    status: z.literal("ABANDONED").optional(),
    /**
     * BE-04. The `draftVersion` this client last saw. When present, the
     * autosave is refused if the draft has moved on — which is how a second
     * device is stopped from silently overwriting the first.
     *
     * Optional, because a client that has no concurrency story is better off
     * saving than failing, and because BE-03's callers predate this field.
     */
    expectedDraftVersion: z.number().int().min(0).optional(),
  })
  .strict()
  // An empty PATCH is a client bug, and answering 200 to it would hide that.
  .refine((value) => Object.keys(value).length > 0, {
    message: "at least one field must be present",
  });

const AttemptAnswerSchema = z
  .object({
    responseType: z.enum(ANSWER_TYPES),
    // Authored question id — a reference, unique only within its lesson
    // (BE-02 §2.4). Absent for a whole-attempt answer such as an essay.
    questionId: z.number().int().optional(),
    questionNumber: z.number().int().min(1).optional(),
    userAnswer: z.string().max(ANSWER_MAX_LENGTH),
    correctAnswerSnapshot: z.string().max(ANSWER_MAX_LENGTH).optional(),
    isCorrect: z.boolean().optional(),
    score: z.number().int().min(0).optional(),
    maxScore: z.number().int().min(0).optional(),
    answeredAt: z.iso.datetime().optional(),
  })
  .strict();

/**
 * A band estimate is a half-band on IELTS's 0–9 scale. Validated rather than
 * accepted as any float because a band of 6.3 is not a band, and a learner
 * shown one would be looking at a bug with no other symptom.
 */
const BandEstimateSchema = z
  .number()
  .min(0)
  .max(9)
  .refine((value) => Number.isInteger(value * 2), {
    message: "bandEstimate must be a whole or half band",
  });

export const SubmitAttemptRequestSchema = z
  .object({
    submittedAt: z.iso.datetime(),
    timeSpentSeconds: z.number().int().min(0).max(86_400).optional(),
    score: z.number().int().min(0).optional(),
    maxScore: z.number().int().min(0).optional(),
    bandEstimate: BandEstimateSchema.optional(),
    responses: z.array(AttemptAnswerSchema).max(MAX_ANSWERS_PER_ATTEMPT),
  })
  .strict()
  // Both are optional, but a score above its own maximum is never a real
  // submission — it is a client that computed one of the two wrongly.
  .refine(
    (value) => value.score === undefined || value.maxScore === undefined || value.score <= value.maxScore,
    { message: "score must not exceed maxScore" },
  );

export const ListAttemptsQuerySchema = PaginationQuerySchema.extend({
  skill: z.enum(SKILLS).optional(),
  status: z.enum(ATTEMPT_STATUSES).optional(),
}).strict();

export type StartAttemptRequest = z.infer<typeof StartAttemptRequestSchema>;
export type UpdateAttemptRequest = z.infer<typeof UpdateAttemptRequestSchema>;
export type SubmitAttemptRequest = z.infer<typeof SubmitAttemptRequestSchema>;
export type ListAttemptsQuery = z.infer<typeof ListAttemptsQuerySchema>;

export type AttemptAnswerResource = {
  id: string;
  responseType: (typeof ANSWER_TYPES)[number];
  questionId: number | null;
  questionNumber: number | null;
  userAnswer: string;
  correctAnswerSnapshot: string | null;
  isCorrect: boolean | null;
  score: number | null;
  maxScore: number | null;
  answeredAt: string | null;
};

export type AttemptResource = {
  id: string;
  skill: (typeof SKILLS)[number];
  mode: (typeof LEARNING_MODES)[number];
  status: (typeof ATTEMPT_STATUSES)[number];
  contentRef: { lessonId: string; contentVersion: string | null };
  clientRef: string | null;
  draftVersion: number;
  scopeConfig: unknown;
  draftState: unknown;
  startedAt: string;
  submittedAt: string | null;
  timeSpentSeconds: number | null;
  score: number | null;
  maxScore: number | null;
  bandEstimate: number | null;
  responses: AttemptAnswerResource[];
};
