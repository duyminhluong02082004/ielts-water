/**
 * ADM-01 — the address a suspended or banned person can write to (env
 * ADMIN_CONTACT_EMAIL). Read from the environment at call time rather than
 * through the validated schema: a missing or malformed value must hide the
 * "contact us" line, never stop the API from starting.
 */
export function adminContactEmail(env: Record<string, unknown> = process.env): string | null {
  const raw = typeof env.ADMIN_CONTACT_EMAIL === "string" ? env.ADMIN_CONTACT_EMAIL.trim() : "";
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw) ? raw : null;
}
