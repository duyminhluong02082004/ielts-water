import { Injectable } from "@nestjs/common";
import { PaymentsService } from "../payments/payments.service";
import { PrismaService } from "../prisma/prisma.service";
import { aiUsageCounts } from "./ai-usage";
import { DAY_MS } from "./moderation.constants";

type Skill = "READING" | "LISTENING" | "WRITING" | "SPEAKING";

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
    ]);

    const perSkill = (rows: { skill: Skill; _count: { _all: number } }[]) => {
      const out: Record<Skill, number> = { READING: 0, LISTENING: 0, WRITING: 0, SPEAKING: 0 };
      for (const row of rows) out[row.skill] = row._count._all;
      return out;
    };
    const money = { real: { LEARNER: 0, PLATFORM: 0, TUTOR: 0 }, test: { LEARNER: 0, PLATFORM: 0, TUTOR: 0 } } as Record<"real" | "test", Record<string, number>>;
    for (const row of ledger) money[row.testMode ? "test" : "real"][row.account] = row.amountVnd;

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
    };
  }
}
