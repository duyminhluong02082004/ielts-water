import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { MessagingService } from "../messaging/messaging.service";
import type { ModerationEmailKind } from "../messaging/email-templates";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { adminContactEmail } from "./contact-email";
import { REPORTED_NOTICE_THROTTLE_MS } from "./moderation.constants";
import { banDeadline, formatDeadline } from "./suspension.rules";

/**
 * ADM-01 — tells the reported or suspended person what happened: an in-app
 * notification and an email, in Vietnamese. Deliberately given only the
 * person's id and the admin's own words, never a report: there is nothing here
 * that could reveal who reported.
 *
 * Best-effort, like every notification in the app: a failed email must not
 * undo the suspension it is about.
 */
@Injectable()
export class ModerationNoticeService {
  private readonly logger = new Logger(ModerationNoticeService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly messaging: MessagingService,
    private readonly config: ConfigService,
  ) {}

  /** "You were reported" — at most one per person per 24 h, so a pile-on cannot be used to spam them. */
  async reported(userId: string): Promise<boolean> {
    try {
      const recent = await this.prisma.notification.findFirst({
        where: { userId, kind: "moderation.reported", createdAt: { gte: new Date(Date.now() - REPORTED_NOTICE_THROTTLE_MS) } },
        select: { id: true },
      });
      if (recent) return false;
      await this.send(userId, "moderation.reported", "reported", {});
      return true;
    } catch (error) {
      this.warn("reported", error);
      return false;
    }
  }

  suspended(userId: string, input: { reason: string | null; suspendedAt: Date }): Promise<void> {
    const deadline = formatDeadline(banDeadline(input.suspendedAt));
    return this.send(userId, "moderation.suspended", "suspended", { reason: input.reason, deadline });
  }

  reminder(userId: string, suspendedAt: Date): Promise<void> {
    return this.send(userId, "moderation.suspension_reminder", "suspension_reminder", { deadline: formatDeadline(banDeadline(suspendedAt)) });
  }

  banned(userId: string, reason: string | null): Promise<void> {
    return this.send(userId, "moderation.banned", "banned", { reason });
  }

  lifted(userId: string, reason: string | null): Promise<void> {
    return this.send(userId, "moderation.lifted", "lifted", { reason });
  }

  appealDecided(userId: string, approved: boolean, reason: string | null): Promise<void> {
    return this.send(userId, "moderation.appeal_decided", approved ? "appeal_approved" : "appeal_rejected", { reason, approved });
  }

  private async send(userId: string, kind: Parameters<NotificationsService["notify"]>[0]["kind"], emailKind: ModerationEmailKind, data: { reason?: string | null; deadline?: string; approved?: boolean }): Promise<void> {
    try {
      const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { email: true, displayName: true } });
      if (!user) return;
      await this.notifications.notify({ userId, category: "SECURITY", kind, payload: { reason: data.reason ?? null, deadline: data.deadline ?? null, approved: data.approved ?? null } });
      const origin = String(this.config.get("WEB_APP_ORIGIN") ?? process.env.WEB_APP_ORIGIN ?? "http://localhost:3000").replace(/\/+$/, "");
      await this.messaging.sendModerationEmail(user.email, {
        displayName: user.displayName,
        kind: emailKind,
        reason: data.reason ?? null,
        deadline: data.deadline ?? null,
        appealUrl: `${origin}/appeal`,
        contactEmail: adminContactEmail(),
      });
    } catch (error) {
      this.warn(kind, error);
    }
  }

  private warn(what: string, error: unknown): void {
    this.logger.warn(`moderation notice ${what} failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}
