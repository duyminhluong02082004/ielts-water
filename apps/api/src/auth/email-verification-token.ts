import { createHash, randomBytes } from "node:crypto";

/**
 * ACC-04 email verification tokens — the same opaque-token-plus-hash shape
 * as `password-reset-token.ts`, deliberately kept as a separate file and a
 * separate table rather than a shared, purpose-typed one; see the ACC-05
 * record §2 for why.
 */

const TOKEN_BYTES = 32;

/**
 * 24 hours — deliberately longer than a password reset's 30 minutes. A
 * missed verification link is a lower-stakes, less time-sensitive miss: the
 * account works either way, and nothing in this task gates on the result.
 */
export const EMAIL_VERIFICATION_TOKEN_LIFETIME_MS = 24 * 60 * 60 * 1000;

export function createEmailVerificationToken(): string {
  return randomBytes(TOKEN_BYTES).toString("base64url");
}

export function hashEmailVerificationToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
