import { Injectable } from "@nestjs/common";
import type { Prisma } from "../generated/prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import type { ListAuditQuery } from "./admin.schema";
import { AUDIT_TARGET_LABELS, auditLabel } from "./audit-labels";

const PAGE_SIZE = 30;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function contentName(metadata: Record<string, unknown>): string | null {
  const title = typeof metadata.title === "string" ? metadata.title : null;
  const skill = typeof metadata.skill === "string" ? metadata.skill[0] + metadata.skill.slice(1).toLowerCase() : null;
  return title ? (skill ? `${skill}: ${title}` : title) : null;
}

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

    // ADM-02: say WHO a user-shaped target is (display name, else the email), not just "Người dùng".
    const userIds = [...new Set([...rows.filter((row) => row.targetType === "USER").map((row) => row.targetId), ...profileUser.values()])].filter((id) => UUID.test(id));
    const users = userIds.length ? await this.prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, displayName: true, email: true } }) : [];
    const userName = new Map(users.map((user) => [user.id, user.displayName?.trim() || user.email]));

    return {
      page: query.page,
      pageSize: PAGE_SIZE,
      total,
      items: rows.map((row) => {
        const metadata = (row.metadata ?? {}) as Record<string, unknown>;
        const targetUserId = row.targetType === "USER" ? row.targetId : (profileUser.get(row.targetId) ?? null);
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
            userId: targetUserId,
            // A person's name (a deleted account has none), or the content's title for a content change.
            name: row.targetType === "CONTENT" ? contentName(metadata) : targetUserId ? (userName.get(targetUserId) ?? null) : null,
          },
        };
      }),
    };
  }
}
