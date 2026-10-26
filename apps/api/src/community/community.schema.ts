import { z } from "zod";
import { isValidTimeZone } from "../progress/progress-rules";

/**
 * SOC-01 — wire schemas for the community. Strict, like every other request
 * schema here: an unrecognised field is refused, not ignored — so a client
 * cannot slip in an author, a score or a moderation status.
 */

export const POST_TYPES = ["STATUS", "BLOG", "JOURNAL", "QUESTION", "RESOURCE", "EXPERIENCE", "ACHIEVEMENT"] as const;
/** Types a learner writes freely. ACHIEVEMENT is only ever made from a verified result (SOC-02). */
export const WRITABLE_POST_TYPES = ["STATUS", "BLOG", "JOURNAL", "QUESTION", "RESOURCE", "EXPERIENCE"] as const;

export const TITLE_MAX = 160;
export const BODY_MAX = 20_000;
export const COMMENT_MAX = 4_000;
export const MAX_TAGS = 5;

const Title = z.string().trim().min(3).max(TITLE_MAX);
const Body = z.string().trim().min(1).max(BODY_MAX);
const TagSlugs = z.array(z.string().trim().min(1).max(60)).max(MAX_TAGS);

export const CreatePostSchema = z
  .object({
    type: z.enum(WRITABLE_POST_TYPES),
    title: Title.optional(),
    body: Body,
    tags: TagSlugs.default([]),
    visibility: z.enum(["PUBLIC", "PRIVATE"]).default("PUBLIC"),
  })
  .strict();
export type CreatePost = z.infer<typeof CreatePostSchema>;

export const UpdatePostSchema = z
  .object({
    title: Title.nullable().optional(),
    body: Body.optional(),
    tags: TagSlugs.optional(),
    visibility: z.enum(["PUBLIC", "PRIVATE"]).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, { message: "at least one field must be supplied" });
export type UpdatePost = z.infer<typeof UpdatePostSchema>;

export const ListPostsQuerySchema = z
  .object({
    sort: z.enum(["new", "top", "active"]).default("new"),
    /** For "top": how far back to count. */
    period: z.enum(["week", "month", "all"]).default("week"),
    tag: z.string().trim().min(1).max(60).optional(),
    type: z.enum(POST_TYPES).optional(),
    q: z.string().trim().min(2).max(100).optional(),
    author: z.uuid().optional(),
    saved: z.enum(["true"]).optional(),
    cursor: z.string().min(1).max(500).optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();
export type ListPostsQuery = z.infer<typeof ListPostsQuerySchema>;

/** 1 up, -1 down, 0 takes the vote back. */
export const VoteSchema = z.object({ value: z.union([z.literal(1), z.literal(-1), z.literal(0)]) }).strict();

export const CreateCommentSchema = z
  .object({
    body: z.string().trim().min(1).max(COMMENT_MAX),
    parentId: z.uuid().optional(),
  })
  .strict();
export type CreateComment = z.infer<typeof CreateCommentSchema>;

export const UpdateCommentSchema = z.object({ body: z.string().trim().min(1).max(COMMENT_MAX) }).strict();

export const REPORT_REASONS = ["SPAM", "HARASSMENT", "MISINFORMATION", "INAPPROPRIATE", "COPYRIGHT", "OTHER"] as const;

export const CreateReportSchema = z
  .object({
    targetType: z.enum(["POST", "COMMENT", "USER"]),
    targetId: z.uuid(),
    reason: z.enum(REPORT_REASONS),
    details: z.string().trim().max(1000).optional(),
  })
  .strict();
export type CreateReport = z.infer<typeof CreateReportSchema>;

export const ListReportsQuerySchema = z
  .object({
    status: z.enum(["PENDING", "REVIEWING", "RESOLVED", "DISMISSED"]).default("PENDING"),
    cursor: z.string().min(1).max(500).optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();

/**
 * A moderator's decision on everything reported about one target. HIDE takes
 * the post or comment out of every feed; RESTORE brings a hidden one back;
 * DISMISS closes the reports without touching the content. A reason is
 * required: it is what the audit trail is for.
 */
export const ModerationActionSchema = z
  .object({
    targetType: z.enum(["POST", "COMMENT", "USER"]),
    targetId: z.uuid(),
    action: z.enum(["HIDE", "RESTORE", "DISMISS"]),
    reason: z.string().trim().min(3).max(1000),
  })
  .strict();
export type ModerationAction = z.infer<typeof ModerationActionSchema>;

// ---- SOC-02 -----------------------------------------------------------------

const TimeZone = z.string().trim().min(1).max(64).refine(isValidTimeZone, { message: "Unknown time zone" }).default("UTC");
const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "expected YYYY-MM-DD");

export const AchievementsQuerySchema = z.object({ tz: TimeZone }).strict();

export const ShareAchievementSchema = z
  .object({
    body: z.string().trim().max(BODY_MAX).optional(),
    visibility: z.enum(["PUBLIC", "PRIVATE"]).default("PUBLIC"),
    tz: TimeZone,
  })
  .strict();
export type ShareAchievement = z.infer<typeof ShareAchievementSchema>;

export const JournalSummaryQuerySchema = z.object({ date: Day, tz: TimeZone }).strict();

export const CreateJournalSchema = z
  .object({
    date: Day,
    tz: TimeZone,
    body: Body,
    tags: TagSlugs.default([]),
    visibility: z.enum(["PUBLIC", "PRIVATE"]).default("PUBLIC"),
  })
  .strict();
export type CreateJournal = z.infer<typeof CreateJournalSchema>;
