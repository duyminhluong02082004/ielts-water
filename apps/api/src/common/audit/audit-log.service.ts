import { Global, Injectable, Module } from "@nestjs/common";
import type { InputJsonValue } from "../../generated/prisma/internal/prismaNamespace";
import { PrismaService } from "../../prisma/prisma.service";
import { PrismaModule } from "../../prisma/prisma.module";

/**
 * SOC-01 — the audit trail: who did what to what, and why. Every moderation
 * action records here, and later tutor review and finance will too.
 *
 * Append-only by construction: this service has no update or delete.
 * `metadata` holds what the action changed. It must never hold identity
 * documents or other sensitive personal data — those stay with their own
 * restricted records, and the log refers to them by id only.
 */
@Injectable()
export class AuditLogService {
  constructor(private readonly prisma: PrismaService) {}

  async record(entry: {
    actorId: string | null;
    action: string;
    targetType: string;
    targetId: string;
    reason?: string | null;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        actorId: entry.actorId,
        action: entry.action,
        targetType: entry.targetType,
        targetId: entry.targetId,
        reason: entry.reason ?? null,
        metadata: entry.metadata as InputJsonValue | undefined,
      },
    });
  }

  list(targetType: string, targetId: string) {
    return this.prisma.auditLog.findMany({
      where: { targetType, targetId },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { id: true, action: true, reason: true, metadata: true, createdAt: true, actor: { select: { id: true, displayName: true } } },
    });
  }
}

/** Global: any module that acts on behalf of an admin or moderator records here. */
@Global()
@Module({
  imports: [PrismaModule],
  providers: [AuditLogService],
  exports: [AuditLogService],
})
export class AuditModule {}
