import { Injectable } from "@nestjs/common";
import type { Prisma } from "../generated/prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import type { ListAuditQuery } from "./admin.schema";
import { AUDIT_TARGET_LABELS, auditLabel } from "./audit-labels";

const PAGE_SIZE = 30;

/** ADM-01 — the audit feed: AuditLog, newest first, with Vietnamese labels and a user to link to when there is one. */
@Injectable()
export class AdminAuditService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListAuditQuery) {
    const where: Prisma.AuditLogWhereInput = {
      ...(query.action ? { action: { startsWith: query.action } } : {}),
      ...(query.actor ? { actorId: query.actor } : {}),
      ...(query.target ? { targetId: query.target } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        select: { id: true, action: true, targetType: true, targetId: true, reason: true, metadata: true, createdAt: true, actor: { select: { id: true, displayName: true, email: true } } },
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    // A tutor-profile entry links to the person, so resolve those in one query.
    const profileIds = [...new Set(rows.filter((row) => row.targetType === "TUTOR_PROFILE").map((row) => row.targetId))];
    const profiles = profileIds.length ? await this.prisma.tutorProfile.findMany({ where: { id: { in: profileIds } }, select: { id: true, userId: true } }) : [];
    const profileUser = new Map(profiles.map((profile) => [profile.id, profile.userId]));

    return {
      page: query.page,
      pageSize: PAGE_SIZE,
      total,
      items: rows.map((row) => {
        const metadata = (row.metadata ?? {}) as Record<string, unknown>;
        return {
          id: row.id,
          action: row.action,
          label: auditLabel(row.action),
          createdAt: row.createdAt.toISOString(),
          reason: row.reason,
          // No actor id: the system itself (automatic lock, the 30-day sweep).
          actor: row.actor ? { id: row.actor.id, displayName: row.actor.displayName, email: row.actor.email } : null,
          system: !row.actor && metadata.system === true,
          target: {
            type: row.targetType,
            typeLabel: AUDIT_TARGET_LABELS[row.targetType] ?? row.targetType,
            id: row.targetId,
            userId: row.targetType === "USER" ? row.targetId : (profileUser.get(row.targetId) ?? null),
          },
        };
      }),
    };
  }
}
