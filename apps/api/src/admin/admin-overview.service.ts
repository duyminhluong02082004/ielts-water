import { Injectable } from "@nestjs/common";
import { PaymentsService } from "../payments/payments.service";
import { PrismaService } from "../prisma/prisma.service";
import { aiUsageCounts } from "./ai-usage";
import { DAY_MS } from "./moderation.constants";

type Skill = "READING" | "LISTENING" | "WRITING" | "SPEAKING";

const TREND_DAYS = 14;
const VN_OFFSET_MS = 7 * 60 * 60 * 1000; // Asia/Ho_Chi_Minh is UTC+7, no daylight saving.

/** The last `TREND_DAYS` Vietnam calendar days (oldest first) and the instant the first one begins. */
function trendWindow(now: Date): { start: Date; dates: string[] } {
  const local = new Date(now.getTime() + VN_OFFSET_MS);
  const todayUtc = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  const dates: string[] = [];
  for (let i = TREND_DAYS - 1; i >= 0; i--) dates.push(new Date(todayUtc - i * DAY_MS).toISOString().slice(0, 10));
  return { start: new Date(todayUtc - (TREND_DAYS - 1) * DAY_MS - VN_OFFSET_MS), dates };
}

/**
 * ADM-01 — the numbers on /admin. Everything is a count or an aggregate
 * (one query per figure, run together), never a row-by-row loop.
 */
@Injectable()
export class AdminOverviewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
  ) {}

  async overview(now: Date = new Date()) {
    const since7 = new Date(now.getTime() - 7 * DAY_MS);
    const since30 = new Date(now.getTime() - 30 * DAY_MS);
    const trend = trendWindow(now);

    const [
      usersTotal,
      usersNew7,
      active7,
      suspended,
      banned,
      attempts7,
      attempts30,
      tutorsApproved,
      tutorsPending,
      bookingsUpcoming,
      bookingsCompleted30,
      ledger,
      openDisputes,
      pendingReports,
      pendingUserReports,
      escalatedReports,
      manualRefundsDue,
      unappliedPayments,
      pendingAppeals,
      autoSuspendedToReview,
      ai7,
      newUsersByDay,
      attemptsByDay,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { createdAt: { gte: since7 } } }),
      // Active = a signed-in session used, or an attempt started, in the last 7 days. One DISTINCT over a UNION, so a person counted once.
      this.prisma.$queryRaw<{ n: bigint }[]>`SELECT COUNT(*) AS n FROM (SELECT "userId" FROM "Session" WHERE "lastUsedAt" >= ${since7} UNION SELECT "userId" FROM "Attempt" WHERE "startedAt" >= ${since7}) t`,
      this.prisma.user.count({ where: { suspendedAt: { not: null }, bannedAt: null } }),
      this.prisma.user.count({ where: { bannedAt: { not: null } } }),
      this.prisma.attempt.groupBy({ by: ["skill"], where: { startedAt: { gte: since7 } }, _count: { _all: true } }),
      this.prisma.attempt.groupBy({ by: ["skill"], where: { startedAt: { gte: since30 } }, _count: { _all: true } }),
      this.prisma.tutorProfile.count({ where: { status: "APPROVED" } }),
      this.prisma.tutorProfile.count({ where: { status: "SUBMITTED" } }),
      this.prisma.booking.count({ where: { status: "CONFIRMED", startsAt: { gt: now } } }),
      this.prisma.booking.count({ where: { status: "COMPLETED", startsAt: { gte: since30 } } }),
      this.payments.ledgerTotals(),
      this.prisma.dispute.count({ where: { status: "OPEN" } }),
      this.prisma.report.count({ where: { status: "PENDING" } }),
      this.prisma.report.count({ where: { status: "PENDING", targetType: "USER" } }),
      this.prisma.report.count({ where: { status: "REVIEWING" } }),
      this.prisma.order.count({ where: { manualRefundDueAt: { not: null }, manualRefundDoneAt: null } }),
      this.prisma.paymentEvent.count({ where: { unappliedReason: { not: null }, resolvedAt: null } }),
      this.prisma.suspensionAppeal.count({ where: { status: "PENDING" } }),
      // Locked by the system and not yet confirmed by an admin.
      this.prisma.user.count({ where: { suspendedAt: { not: null }, suspendedById: null, bannedAt: null } }),
      aiUsageCounts(this.prisma, since7),
      // Two grouped queries for the 14-day trend, not one per day. Both columns are timestamptz, so `AT TIME ZONE` yields the Vietnam wall-clock time directly.
      this.prisma.$queryRaw<{ day: string; n: bigint }[]>`SELECT to_char("createdAt" AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') AS day, COUNT(*) AS n FROM "User" WHERE "createdAt" >= ${trend.start} GROUP BY 1`,
      this.prisma.$queryRaw<{ day: string; n: bigint }[]>`SELECT to_char("startedAt" AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') AS day, COUNT(*) AS n FROM "Attempt" WHERE "startedAt" >= ${trend.start} GROUP BY 1`,
    ]);

    const perSkill = (rows: { skill: Skill; _count: { _all: number } }[]) => {
      const out: Record<Skill, number> = { READING: 0, LISTENING: 0, WRITING: 0, SPEAKING: 0 };
      for (const row of rows) out[row.skill] = row._count._all;
      return out;
    };
    const money = { real: { LEARNER: 0, PLATFORM: 0, TUTOR: 0 }, test: { LEARNER: 0, PLATFORM: 0, TUTOR: 0 } } as Record<"real" | "test", Record<string, number>>;
    for (const row of ledger) money[row.testMode ? "test" : "real"][row.account] = row.amountVnd;

    const byDay = (rows: { day: string; n: bigint }[]) => new Map(rows.map((row) => [row.day, Number(row.n)]));
    const newUsersMap = byDay(newUsersByDay);
    const attemptsMap = byDay(attemptsByDay);

    return {
      generatedAt: now.toISOString(),
      users: { total: usersTotal, new7Days: usersNew7, active7Days: Number(active7[0]?.n ?? 0), suspended, banned },
      attempts: { last7Days: perSkill(attempts7), last30Days: perSkill(attempts30) },
      tutors: { approved: tutorsApproved, pendingApplications: tutorsPending },
      bookings: { upcoming: bookingsUpcoming, completedLast30Days: bookingsCompleted30 },
      money,
      queues: {
        pendingTutorApplications: tutorsPending,
        openDisputes,
        pendingReports,
        pendingUserReports,
        escalatedReports,
        manualRefundsDue,
        unappliedPayments,
        pendingAppeals,
        autoSuspendedToReview,
      },
      aiUsage: { last7Days: ai7 },
      trend: { days: trend.dates.map((date) => ({ date, newUsers: newUsersMap.get(date) ?? 0, attempts: attemptsMap.get(date) ?? 0 })) },
    };
  }
}
