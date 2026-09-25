import { z } from "zod";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "./password";

/**
 * ACC-01 wire schemas. Strict, per PLAT-02 §4.3.
 *
 * On the password rule: a length floor and nothing else. No "must contain a
 * digit and a symbol" — composition rules push people towards `Password1!`
 * and away from the long passphrases that are actually stronger, which is why
 * NIST dropped them. Ten characters is the floor; the ceiling exists so a
 * login cannot be used to make the server do unbounded scrypt work.
 */

const EmailSchema = z
  .string()
  .trim()
  .min(3)
  .max(320)
  .refine((value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), {
    message: "must be an email address",
  });

const PasswordSchema = z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH);

export const RegisterRequestSchema = z
  .object({
    email: EmailSchema,
    password: PasswordSchema,
    displayName: z.string().trim().min(1).max(100).optional(),
  })
  .strict();

export const LoginRequestSchema = z
  .object({
    email: EmailSchema,
    // Not PasswordSchema: an existing password that predates a rule change
    // must still be presentable. Only the ceiling applies here.
    password: z.string().min(1).max(PASSWORD_MAX_LENGTH),
  })
  .strict();

/**
 * ACC-02 — the only thing a learner may change about their own account here.
 *
 * Deliberately **not** editable:
 *
 * - `email` — changing it is an identity change and needs verification of the
 *   new address before it takes effect, or an account can be moved to an
 *   address its owner does not control. That is `ACC-04`'s machinery.
 * - `role` — granted, never self-assigned (`ACC-09`, `BE-02`). The strict
 *   schema means sending it is a 400 rather than a silent no-op, so an
 *   attempt is visible instead of merely ineffective.
 * - `emailVerified` — a claim about the world, not a preference.
 *
 * `null` clears the display name; omitting the field leaves it alone. Both are
 * meaningful, which is why this is nullable rather than just optional.
 */
export const UpdateAccountRequestSchema = z
  .object({
    displayName: z.string().trim().min(1).max(100).nullable().optional(),
  })
  .strict()
  // An empty PATCH is a client bug, and a 200 would hide it.
  .refine((value) => Object.keys(value).length > 0, {
    message: "at least one field must be present",
  });

/**
 * ACC-08 — both leaving actions require the current password.
 *
 * A live session is not enough authorisation to end an account. A borrowed
 * laptop, or a session token that leaked, would otherwise be able to delete
 * someone's work irreversibly — and unlike every other action here, that one
 * cannot be undone by signing back in.
 */
export const ConfirmPasswordRequestSchema = z
  .object({
    password: z.string().min(1).max(PASSWORD_MAX_LENGTH),
  })
  .strict();

/**
 * ACC-06 — change password while signed in.
 *
 * `currentPassword` has no length floor: an existing password that predates a
 * rule change must still be presentable, exactly as on login. `newPassword`
 * does, because it is being created now.
 */
export const ChangePasswordRequestSchema = z
  .object({
    currentPassword: z.string().min(1).max(PASSWORD_MAX_LENGTH),
    newPassword: PasswordSchema,
  })
  .strict()
  // Re-submitting the same password is a no-op the learner thinks worked, and
  // it would also revoke their other sessions for nothing.
  .refine((value) => value.currentPassword !== value.newPassword, {
    message: "the new password must be different from the current one",
    path: ["newPassword"],
  });

/**
 * ACC-05 — request a reset link. Deliberately just the email: this endpoint
 * always answers the same way regardless of what it finds (`auth.service.ts`),
 * so there is nothing else for the caller to send.
 */
export const RequestPasswordResetRequestSchema = z
  .object({
    email: EmailSchema,
  })
  .strict();

/**
 * ACC-05 — confirm a reset. `token` has no length floor beyond 1: it is
 * opaque, caller-supplied, and a malformed one fails the lookup exactly like
 * an expired one, not the validator. `newPassword` gets the full
 * `PasswordSchema` floor, same as any newly created password.
 */
export const ConfirmPasswordResetRequestSchema = z
  .object({
    token: z.string().min(1).max(500),
    newPassword: PasswordSchema,
  })
  .strict();

/**
 * ACC-04 — confirm an email verification link. Same shape reasoning as
 * `ConfirmPasswordResetRequestSchema`: `token` is opaque and caller-supplied,
 * so a malformed one fails the lookup rather than the validator.
 */
export const ConfirmEmailVerificationRequestSchema = z
  .object({
    token: z.string().min(1).max(500),
  })
  .strict();

export type ChangePasswordRequest = z.infer<typeof ChangePasswordRequestSchema>;
export type ConfirmPasswordRequest = z.infer<typeof ConfirmPasswordRequestSchema>;
export type UpdateAccountRequest = z.infer<typeof UpdateAccountRequestSchema>;
export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;
export type LoginRequest = z.infer<typeof LoginRequestSchema>;
export type RequestPasswordResetRequest = z.infer<typeof RequestPasswordResetRequestSchema>;
export type ConfirmPasswordResetRequest = z.infer<typeof ConfirmPasswordResetRequestSchema>;
export type ConfirmEmailVerificationRequest = z.infer<typeof ConfirmEmailVerificationRequestSchema>;
