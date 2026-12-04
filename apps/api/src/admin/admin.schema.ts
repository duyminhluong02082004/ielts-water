import { z } from "zod";
import { APPEAL_MESSAGE_MAX, APPEAL_MESSAGE_MIN } from "./moderation.constants";

/**
 * ADM-01 — wire schemas for the admin area. Strict, like every request schema
 * in the API: an unknown field is a 400, not silently ignored.
 */

export const USER_ROLES = ["LEARNER", "TEACHER", "MODERATOR", "ADMIN"] as const;

export const ListUsersQuerySchema = z
  .object({
    q: z.string().trim().min(1).max(100).optional(),
    role: z.enum(USER_ROLES).optional(),
    status: z.enum(["active", "suspended", "banned", "deactivated"]).optional(),
    page: z.coerce.number().int().min(1).max(10_000).default(1),
  })
  .strict();
export type ListUsersQuery = z.infer<typeof ListUsersQuerySchema>;

const Reason = z.string().trim().min(3).max(1000);

export const ChangeRoleSchema = z.object({ role: z.enum(USER_ROLES), reason: Reason }).strict();
export type ChangeRole = z.infer<typeof ChangeRoleSchema>;

export const SuspendSchema = z.object({ reason: Reason, reportIds: z.array(z.uuid()).max(100).optional() }).strict();
export type Suspend = z.infer<typeof SuspendSchema>;

export const UnsuspendSchema = z.object({ reason: Reason }).strict();
export type Unsuspend = z.infer<typeof UnsuspendSchema>;

export const BanSchema = z.object({ reason: Reason }).strict();
export type Ban = z.infer<typeof BanSchema>;

export const ContactedSchema = z.object({ note: z.string().trim().max(1000).optional() }).strict();
export type Contacted = z.infer<typeof ContactedSchema>;

export const ListAppealsQuerySchema = z
  .object({
    status: z.enum(["PENDING", "APPROVED", "REJECTED"]).default("PENDING"),
    page: z.coerce.number().int().min(1).max(10_000).default(1),
  })
  .strict();
export type ListAppealsQuery = z.infer<typeof ListAppealsQuerySchema>;

export const DecideAppealSchema = z.object({ decision: z.enum(["APPROVE", "REJECT"]), reason: Reason }).strict();
export type DecideAppeal = z.infer<typeof DecideAppealSchema>;

/** Proof of ownership for a suspended person: the same email + password as sign-in. */
export const AppealCredentialsSchema = z.object({ email: z.string().trim().min(3).max(254), password: z.string().min(1).max(256) }).strict();
export type AppealCredentials = z.infer<typeof AppealCredentialsSchema>;

/** Multipart text fields of a new appeal (the images come as files). */
export const SubmitAppealSchema = AppealCredentialsSchema.extend({ message: z.string().trim().min(APPEAL_MESSAGE_MIN).max(APPEAL_MESSAGE_MAX) }).strict();
export type SubmitAppeal = z.infer<typeof SubmitAppealSchema>;

export const ListAuditQuerySchema = z
  .object({
    /** Matches the start of the action key: "tutor" finds every tutor.* entry. */
    action: z.string().trim().min(1).max(80).optional(),
    /** Who did it. */
    actor: z.uuid().optional(),
    /** What it was done to (the target's id: a user, a post, an order…). */
    target: z.uuid().optional(),
    page: z.coerce.number().int().min(1).max(10_000).default(1),
  })
  .strict();
export type ListAuditQuery = z.infer<typeof ListAuditQuerySchema>;
