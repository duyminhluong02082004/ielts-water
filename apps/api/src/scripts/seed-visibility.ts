/**
 * ADM-02 — the seeds delete and re-create content rows. This is what they carry over from the row they are
 * replacing, so re-seeding never silently un-hides (or un-archives) something an admin took down.
 * No existing row (first seed): nothing, and the column defaults apply (PUBLISHED).
 */
export function keepVisibility<S extends string>(existing: { status: S; hiddenAt: Date | null } | null | undefined): { status?: S; hiddenAt?: Date | null } {
  return existing ? { status: existing.status, hiddenAt: existing.hiddenAt } : {};
}
