/**
 * SOC-01 — pure rules for the community: paging cursors for each sort, the
 * per-person write limits, and how a post is shortened for a feed.
 */

// ---- write limits ----------------------------------------------------------
// Counted from the database (they survive a restart), per person, on top of
// the global per-address limiter. Generous for a person, tight for a script.

export const WRITE_LIMITS = {
  /** Posts in 10 minutes, and in a day. */
  postsPer10Min: 5,
  postsPerDay: 30,
  /** Comments in 10 minutes. */
  commentsPer10Min: 20,
  /** Reports in a day. */
  reportsPerDay: 20,
} as const;

export const TEN_MINUTES_MS = 10 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;

export function overLimit(counts: { recent: number; daily?: number }, limits: { recent: number; daily?: number }): boolean {
  return counts.recent >= limits.recent || (limits.daily !== undefined && (counts.daily ?? 0) >= limits.daily);
}

// ---- cursors ----------------------------------------------------------------
// Keyset paging: the last row's sort value and id. A tie on the sort value is
// broken by id, so a page boundary never repeats or skips a post.

export type FeedSort = "new" | "top" | "active";
export type Cursor = { value: string | number; id: string };

export function encodeCursor(cursor: Cursor): string {
  return Buffer.from(JSON.stringify(cursor), "utf8").toString("base64url");
}

export function decodeCursor(raw: string | undefined, sort: FeedSort): Cursor | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as Partial<Cursor>;
    if (typeof parsed.id !== "string" || !/^[0-9a-f-]{36}$/i.test(parsed.id)) return null;
    if (sort === "top" ? typeof parsed.value !== "number" : typeof parsed.value !== "string" || Number.isNaN(Date.parse(parsed.value))) return null;
    return { value: parsed.value as string | number, id: parsed.id };
  } catch {
    return null;
  }
}

/** How far back "top" counts. */
export function topSince(period: "week" | "month" | "all", now = Date.now()): Date | null {
  if (period === "all") return null;
  return new Date(now - (period === "week" ? 7 : 30) * DAY_MS);
}

// ---- display ----------------------------------------------------------------

export const FEED_EXCERPT = 600;

/** A post's body as a feed shows it: cut at a word near the limit. */
export function excerpt(body: string, max = FEED_EXCERPT): { text: string; truncated: boolean } {
  if (body.length <= max) return { text: body, truncated: false };
  const cut = body.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return { text: `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`, truncated: true };
}

/** Collapses runs of blank lines a paste can bring; the text itself is kept as typed. */
export function normaliseBody(body: string): string {
  return body.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
