import { BadRequestException, Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import type { InputJsonValue } from "../generated/prisma/internal/prismaNamespace";
import { PrismaService } from "../prisma/prisma.service";
import { decodeCursor, resolveLimit, toPage, type Page } from "../common/http/pagination";
import { deviceFromUserAgent } from "./device-label";
import { renderNotification, type NotificationIcon, type NotificationKind } from "./notification-kinds";

export type NotificationResource = {
  id: string;
  category: "SECURITY" | "REQUESTED" | "PRODUCT";
  kind: string;
  icon: NotificationIcon;
  title: string;
  body: string;
  href: string | null;
  createdAt: string;
  readAt: string | null;
};

export type NotificationPreferencesResource = {
  vocabularyDue: { enabled: boolean; preferredHour: number; timeZone: string };
};

type Notify = {
  userId: string;
  category: "SECURITY" | "REQUESTED" | "PRODUCT";
  kind: NotificationKind;
  payload: Record<string, unknown>;
  /** An unread notification with this key is updated (and moved to the top) instead of repeated. */
  groupKey?: string;
  /** For a grouped notification: how to combine the unread one's payload with the new one. */
  merge?: (previous: Record<string, unknown>) => Record<string, unknown>;
};

const VOCABULARY_DUE = "vocabulary.due";
const SWEEP_EVERY_MS = 10 * 60_000;
const DEFAULT_TIME_ZONE = "Asia/Ho_Chi_Minh";

/**
 * NOTIF-02 — the in-app notification system NOTIF-01 defined. Features call
 * `notify` when something happened; the learner reads them from the bell.
 * Sending never throws into the caller: a notification that could not be
 * stored must not fail the essay assessment or the sign-in it is about.
 */
@Injectable()
export class NotificationsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationsService.name);
  private sweepTimer: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit(): void {
    // Vocabulary reminders: checked every few minutes, sent at most once a
    // local day, at or after the hour the learner chose.
    this.sweepTimer = setInterval(() => void this.sendVocabularyReminders().catch((error: unknown) => this.warn("vocabulary sweep", error)), SWEEP_EVERY_MS);
    this.sweepTimer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.sweepTimer) clearInterval(this.sweepTimer);
  }

  // ---- sending -----------------------------------------------------------

  async notify(input: Notify): Promise<void> {
    try {
      if (input.groupKey) {
        const unread = await this.prisma.notification.findFirst({
          where: { userId: input.userId, groupKey: input.groupKey, readAt: null },
          select: { id: true, payload: true },
        });
        if (unread) {
          const payload = input.merge ? input.merge(unread.payload as Record<string, unknown>) : input.payload;
          // Re-dated, so a grouped notification that grows comes back to the top.
          await this.prisma.notification.update({
            where: { id: unread.id },
            data: { payload: payload as InputJsonValue, createdAt: new Date() },
          });
          return;
        }
      }
      await this.prisma.notification.create({
        data: {
          userId: input.userId,
          category: input.category,
          kind: input.kind,
          payload: input.payload as InputJsonValue,
          groupKey: input.groupKey ?? null,
        },
      });
    } catch (error) {
      this.warn(`notify ${input.kind}`, error);
    }
  }

  /**
   * Remembers the browser a learner signed in from, and tells them when it is
   * one they have not used before. The first browser on record (a new
   * account, or one that predates this feature) is remembered silently.
   */
  async recordSignIn(userId: string, userAgent: string | null): Promise<void> {
    try {
      const device = deviceFromUserAgent(userAgent);
      const known = await this.prisma.knownDevice.findMany({ where: { userId }, select: { deviceKey: true } });
      const seen = known.some((entry) => entry.deviceKey === device.key);
      await this.prisma.knownDevice.upsert({
        where: { userId_deviceKey: { userId, deviceKey: device.key } },
        create: { userId, deviceKey: device.key, label: device.label },
        update: { lastSeenAt: new Date() },
      });
      if (!seen && known.length > 0) {
        await this.notify({ userId, category: "SECURITY", kind: "security.new-sign-in", payload: { device: device.label } });
      }
    } catch (error) {
      this.warn("record sign-in", error);
    }
  }

  // ---- reading -----------------------------------------------------------

  async list(userId: string, query: { cursor?: string; limit?: number }): Promise<Page<NotificationResource> & { unreadCount: number }> {
    const limit = resolveLimit(query.limit);
    const cursor = query.cursor ? decodeCursor(query.cursor) : null;
    const [rows, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where: {
          userId,
          ...(cursor
            ? { OR: [{ createdAt: { lt: new Date(cursor.sortValue) } }, { createdAt: new Date(cursor.sortValue), id: { lt: cursor.id } }] }
            : {}),
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: limit + 1,
      }),
      this.unreadCount(userId),
    ]);
    const items = rows.map((row): NotificationResource => {
      const rendered = renderNotification(row.kind, row.payload as Record<string, unknown>);
      return {
        id: row.id,
        category: row.category,
        kind: row.kind,
        ...rendered,
        createdAt: row.createdAt.toISOString(),
        readAt: row.readAt?.toISOString() ?? null,
      };
    });
    return { ...toPage(items, limit, (item) => ({ id: item.id, sortValue: item.createdAt })), unreadCount };
  }

  unreadCount(userId: string): Promise<number> {
    return this.prisma.notification.count({ where: { userId, readAt: null } });
  }

  /** Marks the given notifications read — or all of them. Never touches someone else's. */
  async markRead(userId: string, ids: string[] | "all"): Promise<{ unreadCount: number }> {
    await this.prisma.notification.updateMany({
      where: { userId, readAt: null, ...(ids === "all" ? {} : { id: { in: ids } }) },
      data: { readAt: new Date() },
    });
    return { unreadCount: await this.unreadCount(userId) };
  }

  // ---- preferences ---------------------------------------------------------

  async getPreferences(userId: string): Promise<NotificationPreferencesResource> {
    const row = await this.prisma.notificationPreference.findUnique({ where: { userId_kind: { userId, kind: VOCABULARY_DUE } } });
    return {
      vocabularyDue: { enabled: row?.enabled ?? false, preferredHour: row?.preferredHour ?? 8, timeZone: row?.timeZone ?? DEFAULT_TIME_ZONE },
    };
  }

  async updatePreferences(userId: string, input: { vocabularyDue: { enabled: boolean; preferredHour: number; timeZone?: string } }): Promise<NotificationPreferencesResource> {
    const { enabled, preferredHour } = input.vocabularyDue;
    const timeZone = input.vocabularyDue.timeZone ?? DEFAULT_TIME_ZONE;
    if (!isTimeZone(timeZone)) {
      throw new BadRequestException({ code: "VALIDATION_FAILED", message: "Unknown time zone.", details: { fields: { timeZone: "INVALID" } } });
    }
    await this.prisma.notificationPreference.upsert({
      where: { userId_kind: { userId, kind: VOCABULARY_DUE } },
      create: { userId, kind: VOCABULARY_DUE, enabled, preferredHour, timeZone },
      update: { enabled, preferredHour, timeZone },
    });
    return this.getPreferences(userId);
  }

  // ---- vocabulary reminders --------------------------------------------------

  /** One reminder a local day, from the chosen hour, only when words really are due. */
  async sendVocabularyReminders(now = new Date()): Promise<number> {
    const preferences = await this.prisma.notificationPreference.findMany({
      where: { kind: VOCABULARY_DUE, enabled: true },
      select: { id: true, userId: true, preferredHour: true, timeZone: true, lastSentOn: true },
    });
    let sent = 0;
    for (const preference of preferences) {
      const local = localDateAndHour(now, preference.timeZone);
      if (local.hour < preference.preferredHour || preference.lastSentOn === local.date) continue;
      const count = await this.prisma.savedVocabularyItem.count({
        where: {
          userId: preference.userId,
          status: { in: ["NEW", "LEARNING"] },
          OR: [{ nextReviewAt: null }, { nextReviewAt: { lte: now } }],
        },
      });
      if (count === 0) continue;
      await this.notify({ userId: preference.userId, category: "REQUESTED", kind: "vocabulary.due", payload: { count }, groupKey: VOCABULARY_DUE });
      await this.prisma.notificationPreference.update({ where: { id: preference.id }, data: { lastSentOn: local.date } });
      sent += 1;
    }
    return sent;
  }

  private warn(what: string, error: unknown): void {
    this.logger.warn(`Notification ${what} failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** The local calendar date (YYYY-MM-DD) and hour (0-23) of `now` in `timeZone`. */
export function localDateAndHour(now: Date, timeZone: string): { date: string; hour: number } {
  const zone = isTimeZone(timeZone) ? timeZone : DEFAULT_TIME_ZONE;
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" })
      .formatToParts(now)
      .map((part) => [part.type, part.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
}
