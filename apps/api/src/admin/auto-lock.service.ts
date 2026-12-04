import { Injectable, Logger } from "@nestjs/common";
import { AuditLogService } from "../common/audit/audit-log.service";
import { isEmailVerificationRequired } from "../messaging/smtp.env";
import { PrismaService } from "../prisma/prisma.service";
import { AUTO_LOCK_WINDOW_MS, DAY_MS } from "./moderation.constants";
import { selectCountedReports, shouldAutoLock } from "./suspension.rules";
import { UserSuspensionService } from "./user-suspension.service";

/**
 * ADM-01 — locks an account automatically when it has more than 3 counted
 * reports (see suspension.rules.ts for what counts). Called after every new
 * report about a person. Staff accounts are never locked this way: they are
 * flagged in the audit log for an admin instead.
 */
@Injectable()
export class AutoLockService {
  private readonly logger = new Logger(AutoLockService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly suspension: UserSuspensionService,
    private readonly audit: AuditLogService,
  ) {}

  async evaluate(userId: string, now: Date = new Date()): Promise<{ counted: number; suspended: boolean; flagged: boolean }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { role: true, suspendedAt: true, suspensionLiftedAt: true } });
    if (!user || user.suspendedAt) return { counted: 0, suspended: false, flagged: false };

    // Only reports made after the last time an admin lifted (User.suspensionLiftedAt, set in the lift's own transaction) a suspension or ban count: what led to that lift has been weighed already, and a report still PENDING from before it must not re-lock the account at once. Evidence is kept; it simply no longer counts.
    const windowStart = Math.max(now.getTime() - AUTO_LOCK_WINDOW_MS, user.suspensionLiftedAt?.getTime() ?? 0);
    const rows = await this.prisma.report.findMany({
      where: { targetType: "USER", targetId: userId, status: { in: ["PENDING", "REVIEWING", "RESOLVED"] }, hasEvidence: true, createdAt: { gte: new Date(windowStart) } },
      select: { id: true, reporterId: true, status: true, hasEvidence: true, createdAt: true, reporter: { select: { suspendedAt: true, createdAt: true, emailVerified: true } } },
    });
    const counted = selectCountedReports(rows, now, { requireVerifiedEmail: isEmailVerificationRequired(process.env) });
    if (!shouldAutoLock(counted.length)) return { counted: counted.length, suspended: false, flagged: false };

    if (user.role === "ADMIN" || user.role === "MODERATOR") {
      // Flag once a day, so a staff member under a pile-on does not fill the audit log.
      const recent = await this.prisma.auditLog.findFirst({ where: { action: "user.auto_lock_skipped_staff", targetType: "USER", targetId: userId, createdAt: { gte: new Date(now.getTime() - DAY_MS) } }, select: { id: true } });
      if (!recent) {
        await this.audit.record({ actorId: null, action: "user.auto_lock_skipped_staff", targetType: "USER", targetId: userId, metadata: { system: true, reportIds: counted.map((report) => report.id), role: user.role } });
      }
      return { counted: counted.length, suspended: false, flagged: true };
    }

    try {
      await this.suspension.autoSuspend(userId, counted.map((report) => report.id));
      return { counted: counted.length, suspended: true, flagged: false };
    } catch (error) {
      // Lost a race with another suspension: the account is suspended either way.
      this.logger.warn(`auto-lock of ${userId} skipped: ${error instanceof Error ? error.message : String(error)}`);
      return { counted: counted.length, suspended: false, flagged: false };
    }
  }
}
