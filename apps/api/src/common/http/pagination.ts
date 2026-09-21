import { BadRequestException } from "@nestjs/common";
import { z } from "zod";

/**
 * PLAT-02 §4.1: a collection is `{ items, nextCursor }`, paged by cursor and
 * never by offset — "a learner saving a word mid-scroll must not cause offset
 * pagination to skip or repeat rows, and cursors stay correct on mobile where
 * a list is scrolled over minutes".
 *
 * The cursor is opaque to clients (§3.1's rule for ids applies here too): it
 * is base64url over `{ id, sortValue }`, so a page boundary is stable even
 * when many rows share a sort timestamp. Nothing about its contents is part
 * of the contract — it is produced and consumed only here.
 */

export const DEFAULT_PAGE_SIZE = 25;
export const MAX_PAGE_SIZE = 100;

export type Page<T> = {
  items: T[];
  nextCursor: string | null;
};

export const PaginationQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).optional(),
    cursor: z.string().min(1).optional(),
  })
  .strict();

export type PaginationQuery = z.infer<typeof PaginationQuerySchema>;

type CursorPayload = { id: string; sortValue: string };

export function encodeCursor(payload: CursorPayload): string {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

/**
 * A malformed cursor is the client's mistake, not a server fault, so it is a
 * 400 with its own code rather than a 500 or a silent reset to page one —
 * silently restarting would look to a learner like the list had jumped.
 */
export function decodeCursor(cursor: string): CursorPayload {
  try {
    const parsed: unknown = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    if (
      parsed &&
      typeof parsed === "object" &&
      typeof (parsed as CursorPayload).id === "string" &&
      typeof (parsed as CursorPayload).sortValue === "string"
    ) {
      return parsed as CursorPayload;
    }
  } catch {
    // fall through to the same error — a cursor that does not decode and one
    // that decodes to the wrong shape are the same problem for a caller.
  }

  throw new BadRequestException({
    code: "INVALID_CURSOR",
    message: "The cursor is not one this endpoint issued.",
  });
}

/**
 * Turns `limit + 1` rows into a page. Fetching one extra row is how the
 * endpoint knows whether a next page exists without a second count query.
 */
export function toPage<T>(
  rows: T[],
  limit: number,
  toCursor: (row: T) => CursorPayload,
): Page<T> {
  if (rows.length <= limit) return { items: rows, nextCursor: null };

  const items = rows.slice(0, limit);
  return { items, nextCursor: encodeCursor(toCursor(items[items.length - 1])) };
}

export function resolveLimit(limit: number | undefined): number {
  return limit ?? DEFAULT_PAGE_SIZE;
}
