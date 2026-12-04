import { Injectable, NotFoundException, UnprocessableEntityException } from "@nestjs/common";
import type { Prisma } from "../generated/prisma/client";
import { AuditLogService } from "../common/audit/audit-log.service";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/current-user";
import { aiUsageCounts, recentAiRequests } from "./ai-usage";
import { auditLabel } from "./audit-labels";
import { banDeadline, clockStopped } from "./suspension.rules";
import type { ChangeRole, ListUsersQuery } from "./admin.schema";

const PAGE_SIZE = 25;
const DAY_MS = 24 * 60 * 60 * 1000;

export type UserStatus = "ACTIVE" | "SUSPENDED" | "BANNED" | "DEACTIVATED";

function statusOf(user: { suspendedAt: Date | null; deactivatedAt: Date | null; bannedAt: Date | null }): UserStatus {
  // A suspension outranks a self-deactivation: it is the one only an admin can lift.
  if (user.bannedAt) return "BANNED";
  if (user.suspendedAt) return "SUSPENDED";
  if (user.deactivatedAt) return "DEACTIVATED";
  return "ACTIVE";
}

/** ADM-01 — the user list and a single user's page, and role changes. */
@Injectable()
export class AdminUsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
  ) {}

  async list(query: ListUsersQuery) {
    const where: Prisma.UserWhereInput = {
      ...(query.q ? { OR: [{ email: { contains: query.q, mode: "insensitive" } }, { displayName: { contains: query.q, mode: "insensitive" } }] } : {}),
      ...(query.role ? { role: query.role } : {}),
      ...(query.status === "suspended" ? { suspendedAt: { not: null }, bannedAt: null } : {}),
      ...(query.status === "banned" ? { bannedAt: { not: null } } : {}),
      ...(query.status === "deactivated" ? { suspendedAt: null, deactivatedAt: { not: null } } : {}),
      ...(query.status === "active" ? { suspendedAt: null, deactivatedAt: null } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        skip: (query.page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        select: { id: true, email: true, displayName: true, role: true, emailVerified: true, createdAt: true, suspendedAt: true, deactivatedAt: true, bannedAt: true },
      }),
      this.prisma.user.count({ where }),
    ]);
    return {
      page: query.page,
      pageSize: PAGE_SIZE,
      total,
      items: rows.map((row) => ({
        id: row.id,
        email: row.email,
        displayName: row.displayName,
        role: row.role,
        emailVerified: row.emailVerified,
        status: statusOf(row),
        createdAt: row.createdAt.toISOString(),
      })),
    };
  }

  async detail(id: string, viewerId?: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        displayName: true,
        role: true,
        emailVerified: true,
        createdAt: true,
        deactivatedAt: true,
        suspendedAt: true,
        suspendedReason: true,
        suspendedById: true,
        bannedAt: true,
        suspensionContactedAt: true,
        tutorProfile: { select: { id: true, status: true } },
      },
    });
    if (!user) throw new NotFoundException({ code: "USER_NOT_FOUND", message: "No such user." });

    const now = Date.now();
    const since7 = new Date(now - 7 * DAY_MS);
    const since30 = new Date(now - 30 * DAY_MS);
    const profileId = user.tutorProfile?.id;
    const auditWhere: Prisma.AuditLogWhereInput = { OR: [{ targetType: "USER", targetId: id }, ...(profileId ? [{ targetType: "TUTOR_PROFILE", targetId: profileId }] : [])] };

    const [attempts, lastSession, bookingsAsLearner, bookingsAsTutor, posts, comments, reports, auditRows, suspendedBy, ai7, ai30, aiRecent, appeals] = await Promise.all([
      this.prisma.attempt.groupBy({ by: ["skill"], where: { userId: id }, _count: { _all: true } }),
      this.prisma.session.aggregate({ where: { userId: id }, _max: { lastUsedAt: true } }),
      this.prisma.booking.count({ where: { learnerId: id } }),
      profileId ? this.prisma.booking.count({ where: { tutorProfileId: profileId } }) : Promise.resolve(0),
      this.prisma.post.count({ where: { authorId: id, deletedAt: null } }),
      this.prisma.comment.count({ where: { authorId: id, deletedAt: null } }),
      this.prisma.report.findMany({
        where: { targetType: "USER", targetId: id },
        orderBy: { createdAt: "desc" },
        take: 50,
        select: { id: true, reason: true, details: true, status: true, resolution: true, createdAt: true, evidenceImageKeys: true, evidenceRefs: true, reporter: { select: { id: true, displayName: true, email: true } } },
      }),
      this.prisma.auditLog.findMany({
        where: auditWhere,
        orderBy: { createdAt: "desc" },
        take: 20,
        select: { id: true, action: true, reason: true, createdAt: true, actor: { select: { id: true, displayName: true } } },
      }),
      user.suspendedById ? this.prisma.user.findUnique({ where: { id: user.suspendedById }, select: { id: true, displayName: true } }) : Promise.resolve(null),
      aiUsageCounts(this.prisma, since7, { userId: id }),
      aiUsageCounts(this.prisma, since30, { userId: id }),
      recentAiRequests(this.prisma, id, 20),
      this.prisma.suspensionAppeal.findMany({ where: { userId: id }, orderBy: { createdAt: "desc" }, take: 10, select: { id: true, status: true, message: true, imageKeys: true, createdAt: true, decisionReason: true, decidedAt: true } }),
    ]);

    const perSkill = { READING: 0, LISTENING: 0, WRITING: 0, SPEAKING: 0 };
    for (const row of attempts) perSkill[row.skill] = row._count._all;

    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      role: user.role,
      emailVerified: user.emailVerified,
      status: statusOf(user),
      createdAt: user.createdAt.toISOString(),
      // The newest session's last use. Sessions expire and are deleted on sign-out, so this is "last seen while signed in", or null.
      lastActiveAt: lastSession._max.lastUsedAt?.toISOString() ?? null,
      deactivatedAt: user.deactivatedAt?.toISOString() ?? null,
      suspension: user.suspendedAt
        ? {
            at: user.suspendedAt.toISOString(),
            reason: user.suspendedReason,
            by: suspendedBy,
            automatic: user.suspendedById === null,
            banned: user.bannedAt !== null,
            bannedAt: user.bannedAt?.toISOString() ?? null,
            contactedAt: user.suspensionContactedAt?.toISOString() ?? null,
            // null once the clock has stopped (contact or appeal) or the ban has happened.
            banDeadline: user.bannedAt || clockStopped({ suspendedAt: user.suspendedAt, contactedAt: user.suspensionContactedAt, appealTimes: appeals.map((appeal) => appeal.createdAt) }) ? null : banDeadline(user.suspendedAt).toISOString(),
          }
        : null,
      appeals: appeals.map((appeal) => ({ id: appeal.id, status: appeal.status, message: appeal.message, imageCount: appeal.imageKeys.length, createdAt: appeal.createdAt.toISOString(), decisionReason: appeal.decisionReason, decidedAt: appeal.decidedAt?.toISOString() ?? null })),
      attempts: perSkill,
      tutor: user.tutorProfile ? { profileId: user.tutorProfile.id, status: user.tutorProfile.status } : null,
      bookings: { asLearner: bookingsAsLearner, asTutor: bookingsAsTutor },
      community: { posts, comments },
      // An admin looking at their own page never sees who reported them, nor the evidence.
      reportsAgainstRedacted: viewerId === id,
      reportsAgainst: (viewerId === id ? [] : reports).map((report) => ({
        evidence: { images: report.evidenceImageKeys.length, refs: report.evidenceRefs ?? [] },
        id: report.id,
        reason: report.reason,
        details: report.details,
        status: report.status,
        resolution: report.resolution,
        createdAt: report.createdAt.toISOString(),
        reporter: report.reporter,
      })),
      audit: auditRows.map((row) => ({ id: row.id, action: row.action, label: auditLabel(row.action), reason: row.reason, createdAt: row.createdAt.toISOString(), actor: row.actor })),
      aiUsage: { last7Days: ai7, last30Days: ai30, recent: aiRecent },
    };
  }

  /**
   * Changes a role. The role is read from the database on every request
   * (resolveSession), so the change applies from the person's next request
   * without signing them out.
   *
   * The admin rows are locked for the transaction so two admins demoting each
   * other at the same moment cannot leave the site with none.
   */
  async changeRole(admin: AuthenticatedUser, userId: string, input: ChangeRole): Promise<{ role: ChangeRole["role"] }> {
    if (admin.id === userId) throw new UnprocessableEntityException({ code: "CANNOT_CHANGE_OWN_ROLE", message: "You cannot change your own role." });

    const from = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "role" = 'ADMIN' FOR UPDATE`;
      const user = await tx.user.findUnique({ where: { id: userId }, select: { role: true, suspendedAt: true } });
      if (!user) throw new NotFoundException({ code: "USER_NOT_FOUND", message: "No such user." });
      if (user.role === input.role) throw new UnprocessableEntityException({ code: "ROLE_UNCHANGED", message: "The user already has this role." });
      if (input.role === "ADMIN" && user.suspendedAt) throw new UnprocessableEntityException({ code: "USER_SUSPENDED", message: "A suspended account cannot be made an admin." });
      if (user.role === "ADMIN") {
        const admins = await tx.user.count({ where: { role: "ADMIN" } });
        if (admins <= 1) throw new UnprocessableEntityException({ code: "LAST_ADMIN", message: "The last remaining admin cannot be demoted." });
      }
      // Atomic against a concurrent suspension: promoting to ADMIN only succeeds on a row that is still not suspended (and suspending refuses ADMINs in its own guarded write).
      const changed = await tx.user.updateMany({ where: { id: userId, ...(input.role === "ADMIN" ? { suspendedAt: null } : {}) }, data: { role: input.role } });
      if (changed.count !== 1) throw new UnprocessableEntityException({ code: "USER_SUSPENDED", message: "A suspended account cannot be made an admin." });
      return user.role;
    });

    await this.audit.record({ actorId: admin.id, action: "user.role_changed", targetType: "USER", targetId: userId, reason: input.reason, metadata: { from, to: input.role } });
    return { role: input.role };
  }
}
