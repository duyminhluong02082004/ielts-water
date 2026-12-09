import { localDate, zonedToUtc } from "./slots.rules";

/**
 * TUT-05 — whole days a tutor does not teach. A day is a calendar date
 * ("YYYY-MM-DD") in the tutor's time zone (Asia/Ho_Chi_Minh in practice).
 */

/** How far ahead a day off may be set. Longer than the booking window so a holiday can be planned. */
export const DAYS_OFF_MAX_AHEAD = 90;
/** Most days that can be added in one request. */
export const DAYS_OFF_MAX_PER_REQUEST = 31;

export const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** True for a real calendar date written as YYYY-MM-DD (2026-02-30 is not). */
export function isDateKey(value: string): boolean {
  if (!DATE_KEY.test(value)) return false;
  return new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}

/** The calendar date of `instant` in `timeZone`, as YYYY-MM-DD. */
export function dayKey(instant: Date, timeZone: string): string {
  const { year, month, day } = localDate(instant, timeZone);
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Whole days from `from` to `to` (both YYYY-MM-DD). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** The instants [start, end) that make up the local day `key`. */
export function dayBounds(key: string, timeZone: string): { start: Date; end: Date } {
  const [year, month, day] = key.split("-").map(Number);
  const start = zonedToUtc(year, month, day, 0, timeZone);
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  const end = zonedToUtc(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate(), 0, timeZone);
  return { start, end };
}

/** Why a date cannot be blocked, or null when it can. */
export function dayOffProblem(key: string, now: Date, timeZone: string): "PAST_DATE" | "TOO_FAR" | null {
  const ahead = daysBetween(dayKey(now, timeZone), key);
  if (ahead < 0) return "PAST_DATE";
  if (ahead > DAYS_OFF_MAX_AHEAD) return "TOO_FAR";
  return null;
}
