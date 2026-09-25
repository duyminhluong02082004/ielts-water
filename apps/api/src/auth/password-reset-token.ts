import { createHash, randomBytes } from "node:crypto";

/**
 * ACC-05 password reset tokens — the same opaque-token-plus-hash shape as
 * `session.ts`, for the same reason: a `PasswordResetToken` table leak yields
 * no usable link, only hashes.
 */

const TOKEN_BYTES = 32;

/**
 * 30 minutes. Short on purpose: unlike a session, this token is bait for
 * forwarding — a reset link sitting in an inbox for a day is a wider window
 * for it to leak than the few minutes it actually takes to use one.
 */
export const PASSWORD_RESET_TOKEN_LIFETIME_MS = 30 * 60 * 1000;

export function createPasswordResetToken(): string {
  return randomBytes(TOKEN_BYTES).toString("base64url");
}

export function hashPasswordResetToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
