import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { SUSPENSION_BAN_AFTER_MS, SUSPENSION_REMINDER_BEFORE_MS, SUSPENSION_SWEEP_EVERY_MS } from "./moderation.constants";
import { ModerationNoticeService } from "./moderation-notices.service";
import { clockStopped, reminderDue } from "./suspension.rules";
import { UserSuspensionService } from "./user-suspension.service";

/**
 * ADM-01 — the periodic job behind the 30-day rule: every few hours it bans
 * suspensions that outlived their deadline with no appeal and no contact, and
 * sends the one "7 days left" reminder. Same pattern as the vocabulary
 * reminder sweep (a timer started with the module; `unref` so it never holds
 * the process open).
 *
 * Idempotent: each action is claimed with a guarded write (bannedAt IS NULL,
 * reminder not yet sent), so running it twice — or two API instances at once —
 * bans and reminds each person once.
 */
@Injectable()
export class SuspensionSweepService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SuspensionSweepService.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private first: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly suspension: UserSuspensionService,
    private readonly notices: ModerationNoticeService,
  ) {}

  onModuleInit(): void {
    const run = () => void this.sweep().catch((error: unknown) => this.logger.warn(`suspension sweep failed: ${error instanceof Error ? error.message : String(error)}`));
    this.first = setTimeout(run, 30_000);
    this.timer = setInterval(run, SUSPENSION_SWEEP_EVERY_MS);
    this.first.unref?.();
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    if (this.first) clearTimeout(this.first);
  }

  /** `only` restricts the sweep to some accounts (tests share a database with real data). */
  async sweep(now: Date = new Date(), only?: string[]): Promise<{ banned: number; reminded: number }> {
    const candidates = await this.prisma.user.findMany({
      where: { suspendedAt: { not: null, lte: new Date(now.getTime() - (SUSPENSION_BAN_AFTER_MS - SUSPENSION_REMINDER_BEFORE_MS)) }, bannedAt: null, suspensionContactedAt: null, ...(only ? { id: { in: only } } : {}) },
      select: { id: true, suspendedAt: true, suspensionReminderSentAt: true, suspensionAppeals: { select: { createdAt: true } } },
    });

    let banned = 0;
    let reminded = 0;
    for (const user of candidates) {
      const suspendedAt = user.suspendedAt as Date;
      if (clockStopped({ suspendedAt, contactedAt: null, appealTimes: user.suspensionAppeals.map((appeal) => appeal.createdAt) })) continue;

      if (now.getTime() - suspendedAt.getTime() >= SUSPENSION_BAN_AFTER_MS) {
        try {
          await this.suspension.banOverdue(user.id);
          banned += 1;
        } catch {
          // Someone else banned, lifted or changed it first: nothing to do.
        }
        continue;
      }

      if (now.getTime() >= reminderDue(suspendedAt).getTime() && !user.suspensionReminderSentAt) {
        const claimed = await this.prisma.user.updateMany({ where: { id: user.id, suspendedAt, suspensionReminderSentAt: null, bannedAt: null }, data: { suspensionReminderSentAt: now } });
        if (claimed.count === 1) {
          await this.notices.reminder(user.id, suspendedAt);
          reminded += 1;
        }
      }
    }
    return { banned, reminded };
  }
}
