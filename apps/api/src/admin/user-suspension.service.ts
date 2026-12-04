import { ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from "@nestjs/common";
import { AuditLogService } from "../common/audit/audit-log.service";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/current-user";
import { UserSessionEvents } from "../common/session-events";
import { SUSPENSION_BAN_AFTER_MS } from "./moderation.constants";
import { ModerationNoticeService } from "./moderation-notices.service";

/**
 * ADM-01 — suspending, banning and lifting. Kept apart from the rest of the
 * admin code because several doors lead here: the admin's user page, the
 * moderation queue's "Khoá tài khoản", the automatic lock, the 30-day sweep
 * and the appeal decision. The rules live here once so every door enforces
 * them identically.
 *
 * States of an account: ACTIVE → SUSPENDED (admin or automatic) → either
 * lifted (back to ACTIVE) or BANNED (permanent: after 30 days without an
 * appeal or contact, or when an admin says so). Only an admin lifts either.
 */
@Injectable()
export class UserSuspensionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
    private readonly notices: ModerationNoticeService,
    private readonly sessionEvents: UserSessionEvents,
  ) {}

  /** An admin suspends `userId`. */
  async suspend(admin: AuthenticatedUser, userId: string, input: { reason: string; reportIds?: string[] }) {
    if (admin.id === userId) throw new UnprocessableEntityException({ code: "CANNOT_SUSPEND_SELF", message: "You cannot suspend your own account." });
    const user = await this.requireUser(userId);
    if (user.role === "ADMIN") throw new UnprocessableEntityException({ code: "CANNOT_SUSPEND_ADMIN", message: "An admin cannot be suspended. Change their role first." });
    return this.apply(admin.id, userId, input.reason, input.reportIds ?? [], false);
  }

  /**
   * The automatic lock. Never an ADMIN or MODERATOR (the caller checks and
   * flags those instead); actor is "system": no user id, `system: true` in the audit entry.
   */
  async autoSuspend(userId: string, reportIds: string[]) {
    return this.apply(null, userId, "Tài khoản bị khoá tự động vì nhận nhiều báo cáo vi phạm có bằng chứng.", reportIds, true);
  }

  private async apply(actorId: string | null, userId: string, reason: string, reportIds: string[], auto: boolean) {
    const user = await this.requireUser(userId);
    if (user.suspendedAt) throw new ConflictException({ code: "ALREADY_SUSPENDED", message: "This account is already suspended." });

    const linked = [...new Set(reportIds)];
    if (linked.length) {
      const matching = await this.prisma.report.count({ where: { id: { in: linked }, targetType: "USER", targetId: userId } });
      if (matching !== linked.length) throw new UnprocessableEntityException({ code: "REPORT_MISMATCH", message: "Some of those reports are not about this account." });
    }

    const now = new Date();
    const { revoked, closed } = await this.prisma.$transaction(async (tx) => {
      // Guarded write: two admins (or an admin and the automatic lock) suspending at once must not both "win".
      // The role is part of the guarded write, so a concurrent "make admin" and "suspend" cannot both succeed: an ADMIN is never suspended, and the system never locks staff.
      const claimed = await tx.user.updateMany({ where: { id: userId, suspendedAt: null, role: auto ? { notIn: ["ADMIN", "MODERATOR"] } : { not: "ADMIN" } }, data: { suspendedAt: now, suspendedReason: reason, suspendedById: actorId, suspensionContactedAt: null, suspensionReminderSentAt: null, bannedAt: null } });
      if (claimed.count !== 1) {
        const now = await tx.user.findUnique({ where: { id: userId }, select: { role: true, suspendedAt: true } });
        if (now && !now.suspendedAt && (now.role === "ADMIN" || (auto && now.role === "MODERATOR"))) throw new UnprocessableEntityException({ code: "CANNOT_SUSPEND_ADMIN", message: "An admin cannot be suspended. Change their role first." });
        throw new ConflictException({ code: "ALREADY_SUSPENDED", message: "This account is already suspended." });
      }
      const sessions = await tx.session.deleteMany({ where: { userId } });
      // A manual suspension settles every open report. An automatic one leaves them REVIEWING so they stay in the admin queue for a human to confirm or dismiss.
      const reports = await tx.report.updateMany({
        where: { targetType: "USER", targetId: userId, status: { in: ["PENDING", "REVIEWING"] } },
        data: auto ? { status: "REVIEWING", resolution: "Khoá tự động — chờ quản trị viên xem lại" } : { status: "RESOLVED", resolvedById: actorId, resolution: `Tài khoản bị khoá: ${reason}`.slice(0, 1000) },
      });
      return { revoked: sessions.count, closed: reports.count };
    });
    // Sockets drop the moment the suspension is committed, before the slower audit and notice writes.
    this.sessionEvents.revoked(userId);

    await this.audit.record({
      actorId,
      action: auto ? "user.auto_suspended" : "user.suspended",
      targetType: "USER",
      targetId: userId,
      reason,
      metadata: { revokedSessions: revoked, reports: closed, reportIds: linked, ...(auto ? { system: true } : {}) },
    });
    await this.notices.suspended(userId, { reason, suspendedAt: now });
    return { suspendedAt: now.toISOString(), revokedSessions: revoked, closedReports: auto ? 0 : closed };
  }

  /** An admin confirms an automatic suspension after reviewing it: it becomes theirs and the reports are closed as upheld. */
  async confirmAutoSuspension(admin: AuthenticatedUser, userId: string, reason: string) {
    const user = await this.requireUser(userId);
    if (!user.suspendedAt || user.suspendedById !== null) throw new ConflictException({ code: "NOT_AUTO_SUSPENDED", message: "This account was not suspended automatically." });
    const closed = await this.prisma.$transaction(async (tx) => {
      // Guarded: only claims a lock that is still suspended and still the system's — if an admin lifted or took it over meanwhile, nothing changes.
      const claimed = await tx.user.updateMany({ where: { id: userId, suspendedAt: { not: null }, suspendedById: null }, data: { suspendedById: admin.id } });
      if (claimed.count !== 1) throw new ConflictException({ code: "NOT_AUTO_SUSPENDED", message: "This account was not suspended automatically." });
      const reports = await tx.report.updateMany({ where: { targetType: "USER", targetId: userId, status: { in: ["PENDING", "REVIEWING"] } }, data: { status: "RESOLVED", resolvedById: admin.id, resolution: `Xác nhận khoá: ${reason}`.slice(0, 1000) } });
      return reports.count;
    });
    await this.audit.record({ actorId: admin.id, action: "user.suspension_confirmed", targetType: "USER", targetId: userId, reason, metadata: { reports: closed } });
    return { closedReports: closed };
  }

  /**
   * Lifts a suspension or a permanent ban (admin only — the caller's role is
   * enforced at the route). Reports that led to it are dismissed, so the same
   * old reports cannot immediately lock the account again. A pending appeal is
   * approved with it.
   */
  async unsuspend(admin: AuthenticatedUser, userId: string, input: { reason: string; viaAppealId?: string }) {
    const user = await this.requireUser(userId);
    if (!user.suspendedAt) throw new ConflictException({ code: "NOT_SUSPENDED", message: "This account is not suspended." });
    const wasBanned = user.bannedAt !== null;

    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.user.updateMany({
        where: { id: userId, suspendedAt: { not: null } },
        data: { suspendedAt: null, suspendedReason: null, suspendedById: null, suspensionContactedAt: null, suspensionReminderSentAt: null, bannedAt: null, suspensionLiftedAt: new Date() },
      });
      if (claimed.count !== 1) throw new ConflictException({ code: "NOT_SUSPENDED", message: "This account is not suspended." });
      await tx.report.updateMany({
        where: { targetType: "USER", targetId: userId, status: { in: ["REVIEWING", "RESOLVED"] } },
        data: { status: "DISMISSED", resolvedById: admin.id, resolution: `Đã mở khoá: ${input.reason}`.slice(0, 1000) },
      });
      // An appeal this lift answers is claimed first: if someone decided it in the meantime, nothing here happens (and no notice is sent).
      if (input.viaAppealId) {
        const claimedAppeal = await tx.suspensionAppeal.updateMany({ where: { id: input.viaAppealId, status: "PENDING" }, data: { status: "APPROVED", decidedById: admin.id, decidedAt: new Date(), decisionReason: input.reason } });
        if (claimedAppeal.count !== 1) throw new ConflictException({ code: "APPEAL_DECIDED", message: "This appeal has already been decided." });
      }
      await tx.suspensionAppeal.updateMany({ where: { userId, status: "PENDING" }, data: { status: "APPROVED", decidedById: admin.id, decidedAt: new Date(), decisionReason: input.reason } });
    });

    await this.audit.record({ actorId: admin.id, action: wasBanned ? "user.ban_lifted" : "user.unsuspended", targetType: "USER", targetId: userId, reason: input.reason, metadata: input.viaAppealId ? { appealId: input.viaAppealId } : undefined });
    if (input.viaAppealId) await this.notices.appealDecided(userId, true, input.reason);
    else await this.notices.lifted(userId, input.reason);
    return { suspendedAt: null };
  }

  /** An admin makes a suspension permanent. */
  async ban(admin: AuthenticatedUser, userId: string, input: { reason: string }) {
    return this.applyBan(admin.id, userId, input.reason, false);
  }

  /** The sweep's ban: 30 days with no appeal and no contact. Actor "system". */
  async banOverdue(userId: string) {
    return this.applyBan(null, userId, "Quá 30 ngày kể từ khi bị khoá mà không có khiếu nại hay liên hệ.", true);
  }

  private async applyBan(actorId: string | null, userId: string, reason: string, overdue: boolean) {
    const user = await this.requireUser(userId);
    if (!user.suspendedAt) throw new ConflictException({ code: "NOT_SUSPENDED", message: "Only a suspended account can be banned permanently." });
    if (user.bannedAt) throw new ConflictException({ code: "ALREADY_BANNED", message: "This account is already permanently banned." });

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      // The user row is locked first, so an appeal being submitted (which locks it too) and this ban are strictly ordered: the ban sees the appeal, or the appeal sees the ban.
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId}::uuid FOR UPDATE`;
      // The sweep's ban re-checks, inside the transaction, that nobody contacted the person or appealed in time since it looked.
      if (overdue) {
        const since = user.suspendedAt as Date;
        const inTime = await tx.suspensionAppeal.count({ where: { userId, createdAt: { gte: since, lte: new Date(since.getTime() + SUSPENSION_BAN_AFTER_MS) } } });
        if (inTime > 0) throw new ConflictException({ code: "CLOCK_STOPPED", message: "The suspension was appealed in time." });
      }
      const claimed = await tx.user.updateMany({ where: { id: userId, suspendedAt: user.suspendedAt, bannedAt: null, ...(overdue ? { suspensionContactedAt: null } : {}) }, data: { bannedAt: now } });
      if (claimed.count !== 1) throw new ConflictException({ code: overdue ? "CLOCK_STOPPED" : "ALREADY_BANNED", message: "This account cannot be banned now." });
      // Sessions were revoked at suspension; this is belt and braces for a session issued by a stale code path.
      await tx.session.deleteMany({ where: { userId } });
      await tx.suspensionAppeal.updateMany({ where: { userId, status: "PENDING" }, data: { status: "REJECTED", decidedById: actorId, decidedAt: now, decisionReason: reason } });
    });
    this.sessionEvents.revoked(userId);
    await this.audit.record({ actorId, action: overdue ? "user.auto_banned" : "user.banned", targetType: "USER", targetId: userId, reason, metadata: actorId === null ? { system: true } : undefined });
    await this.notices.banned(userId, reason);
    return { bannedAt: now.toISOString() };
  }

  /** An admin reached the person by email: the 30-day clock stops, like an appeal. */
  async markContacted(admin: AuthenticatedUser, userId: string, input: { note?: string }) {
    const user = await this.requireUser(userId);
    if (!user.suspendedAt || user.bannedAt) throw new ConflictException({ code: "NOT_SUSPENDED", message: "Only a suspended (not permanently banned) account can be marked as contacted." });
    const claimed = await this.prisma.user.updateMany({ where: { id: userId, suspendedAt: { not: null }, bannedAt: null, suspensionContactedAt: null }, data: { suspensionContactedAt: new Date() } });
    if (claimed.count !== 1) throw new ConflictException({ code: "ALREADY_CONTACTED", message: "This suspension is already marked as contacted." });
    await this.audit.record({ actorId: admin.id, action: "user.suspension_contacted", targetType: "USER", targetId: userId, reason: input.note ?? null });
    return { contacted: true };
  }

  private async requireUser(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, role: true, suspendedAt: true, suspendedById: true, bannedAt: true } });
    if (!user) throw new NotFoundException({ code: "USER_NOT_FOUND", message: "No such user." });
    return user;
  }
}
