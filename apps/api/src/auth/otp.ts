import { createHash, randomInt, timingSafeEqual } from "node:crypto";

/**
 * ACC-09 — six-digit one-time codes sent by email, for email verification
 * and password reset. Stored only as a hash bound to the user (so equal codes
 * for two users are different rows), short-lived, and limited to a few
 * guesses: six digits are guessable without those limits, not with them.
 */

export const OTP_LIFETIME_MS = 10 * 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
/** A new code is not sent again within this window — a resend button must not become an email cannon. */
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000;

export function createOtp(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

export function hashOtp(userId: string, code: string): string {
  return createHash("sha256").update(`${userId}:${code}`).digest("hex");
}

export function otpMatches(userId: string, code: string, storedHash: string): boolean {
  const candidate = Buffer.from(hashOtp(userId, code.trim()), "hex");
  const stored = Buffer.from(storedHash, "hex");
  return candidate.length === stored.length && timingSafeEqual(candidate, stored);
}

/** What a learner typed: digits only (spaces and dashes from copy-paste are ignored). */
export function normalizeOtp(code: string): string {
  return code.replace(/[\s-]/g, "");
}
