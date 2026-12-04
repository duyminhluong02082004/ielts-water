import { AUTO_LOCK_MIN_REPORTER_AGE_MS, AUTO_LOCK_REPORT_THRESHOLD, AUTO_LOCK_WINDOW_MS, SUSPENSION_BAN_AFTER_MS, SUSPENSION_REMINDER_BEFORE_MS } from "./moderation.constants";

/**
 * ADM-01 — the pure rules behind automatic locking and the 30-day clock.
 * No database and no clock of their own, so each rule has a unit test.
 */

export type CountableReport = {
  id: string;
  reporterId: string;
  status: "PENDING" | "REVIEWING" | "RESOLVED" | "DISMISSED";
  hasEvidence: boolean;
  createdAt: Date;
  reporter: { suspendedAt: Date | null; createdAt: Date; emailVerified: boolean };
};

/**
 * The reports that count towards an automatic lock, one per distinct reporter:
 *  - with evidence;
 *  - open or upheld (never dismissed);
 *  - inside the window;
 *  - from a reporter who is not suspended, whose account is at least a day
 *    old and — only where the site actually requires verification — whose
 *    email is verified. Fresh or throw-away accounts cannot gang up on someone.
 */
export function selectCountedReports(reports: CountableReport[], now: Date, options: { requireVerifiedEmail: boolean }): CountableReport[] {
  const seen = new Set<string>();
  const counted: CountableReport[] = [];
  for (const report of [...reports].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())) {
    if (report.status === "DISMISSED" || !report.hasEvidence) continue;
    if (now.getTime() - report.createdAt.getTime() > AUTO_LOCK_WINDOW_MS) continue;
    const { reporter } = report;
    if (reporter.suspendedAt) continue;
    if (now.getTime() - reporter.createdAt.getTime() < AUTO_LOCK_MIN_REPORTER_AGE_MS) continue;
    if (options.requireVerifiedEmail && !reporter.emailVerified) continue;
    if (seen.has(report.reporterId)) continue;
    seen.add(report.reporterId);
    counted.push(report);
  }
  return counted;
}

/** More than 3 counted reports: the 4th locks the account. */
export function shouldAutoLock(countedReports: number): boolean {
  return countedReports >= AUTO_LOCK_REPORT_THRESHOLD;
}

export function banDeadline(suspendedAt: Date): Date {
  return new Date(suspendedAt.getTime() + SUSPENSION_BAN_AFTER_MS);
}

export function reminderDue(suspendedAt: Date): Date {
  return new Date(suspendedAt.getTime() + SUSPENSION_BAN_AFTER_MS - SUSPENSION_REMINDER_BEFORE_MS);
}

/**
 * Whether the 30-day clock has been stopped: an admin marked the person as
 * contacted, or they appealed (any outcome) inside the 30 days. A rejected
 * appeal does not restart the clock — the account stays suspended until an
 * admin decides.
 */
export function clockStopped(input: { suspendedAt: Date; contactedAt: Date | null; appealTimes: Date[] }): boolean {
  if (input.contactedAt) return true;
  const deadline = banDeadline(input.suspendedAt).getTime();
  return input.appealTimes.some((at) => at.getTime() >= input.suspendedAt.getTime() && at.getTime() <= deadline);
}

/** "04/01/2027" in Vietnam time. */
export function formatDeadline(date: Date): string {
  return new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" }).format(date);
}
