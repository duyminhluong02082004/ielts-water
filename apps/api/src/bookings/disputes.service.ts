import { ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/current-user";
import { AuditLogService } from "../common/audit/audit-log.service";
import { toAuthor } from "../community/community.service";
import { NotificationsService } from "../notifications/notifications.service";
import { refundsByHand } from "../payments/payment-provider";
import { canOpenDispute, paymentSettings } from "../payments/payments.rules";
import { PaymentsService } from "../payments/payments.service";
import { PrismaService } from "../prisma/prisma.service";

const authorSelect = { id: true, displayName: true, avatarKey: true, avatarUpdatedAt: true, createdAt: true } as const;

export type DisputeReason = "TUTOR_NO_SHOW" | "LESSON_CUT_SHORT" | "NOT_AS_DESCRIBED" | "OTHER";

/**
 * PAY-02 — when a paid lesson went wrong. The learner reports it from the
 * start of the lesson until the hold ends; while the report is open the
 * tutor's earning stays held. An admin decides: a full refund, or a
 * rejection (the earning is released). Either way with a reason, sent to
 * both sides and kept in the audit log.
 */
@Injectable()
export class DisputesService {
  private readonly holdHours = paymentSettings(process.env).payoutHoldHours;

  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditLogService,
  ) {}

  async open(user: AuthenticatedUser, bookingId: string, reason: DisputeReason, details: string | undefined) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: { order: { select: { status: true, releasedAt: true } }, dispute: { select: { id: true } }, tutorProfile: { select: { userId: true } } },
    });
    if (!booking || booking.learnerId !== user.id) throw new NotFoundException({ code: "BOOKING_NOT_FOUND", message: "Booking not found." });
    if (booking.dispute) throw new ConflictException({ code: "ALREADY_REPORTED", message: "This lesson has already been reported." });
    if (!["CONFIRMED", "COMPLETED"].includes(booking.status) || booking.order?.status !== "PAID" || booking.order.releasedAt) {
      throw new UnprocessableEntityException({ code: "NOT_DISPUTABLE", message: "This lesson cannot be reported." });
    }
    if (!canOpenDispute(booking.startsAt, booking.endsAt, new Date(), this.holdHours)) {
      throw new UnprocessableEntityException({ code: "OUTSIDE_WINDOW", message: `A lesson can be reported from its start until ${this.holdHours} h after it ends.` });
    }
    const dispute = await this.prisma.dispute.create({ data: { bookingId, learnerId: user.id, reason, details: details?.trim() || null }, select: { id: true, status: true } });
    await this.notifications.notify({ userId: booking.tutorProfile.userId, category: "REQUESTED", kind: "dispute.opened", payload: { bookingId, startsAt: booking.startsAt.toISOString(), reason } });
    return dispute;
  }

  async queue(status: "OPEN" | "REFUNDED" | "REJECTED") {
    const rows = await this.prisma.dispute.findMany({
      where: { status },
      orderBy: { createdAt: "asc" },
      take: 100,
      include: {
        booking: {
          include: {
            order: { select: { amountVnd: true, tutorEarningVnd: true, testMode: true, status: true } },
            learner: { select: { ...authorSelect, email: true } },
            tutorProfile: { select: { id: true, user: { select: { ...authorSelect, email: true } } } },
          },
        },
      },
    });
    return rows.map((row) => ({
      id: row.id,
      status: row.status,
      reason: row.reason,
      details: row.details,
      resolution: row.resolution,
      createdAt: row.createdAt.toISOString(),
      resolvedAt: row.resolvedAt?.toISOString() ?? null,
      booking: {
        id: row.booking.id,
        startsAt: row.booking.startsAt.toISOString(),
        endsAt: row.booking.endsAt.toISOString(),
        note: row.booking.note,
        order: row.booking.order,
      },
      learner: { ...toAuthor(row.booking.learner), email: row.booking.learner.email },
      tutor: { profileId: row.booking.tutorProfile.id, ...toAuthor(row.booking.tutorProfile.user), email: row.booking.tutorProfile.user.email },
    }));
  }

  async resolve(admin: AuthenticatedUser, disputeId: string, decision: "REFUND" | "REJECT", note: string) {
    const dispute = await this.prisma.dispute.findUnique({ where: { id: disputeId }, include: { booking: { include: { order: { select: { id: true, provider: true } }, tutorProfile: { select: { userId: true } } } } } });
    if (!dispute) throw new NotFoundException({ code: "DISPUTE_NOT_FOUND", message: "Dispute not found." });
    if (dispute.status !== "OPEN") throw new ConflictException({ code: "ALREADY_RESOLVED", message: "This dispute is already resolved." });

    if (decision === "REFUND") {
      // An open dispute keeps the earning held, so the order is still refundable.
      if (!dispute.booking.order || !(await this.payments.refund(dispute.booking.order.id))) {
        throw new ConflictException({ code: "NOT_REFUNDABLE", message: "The payment can no longer be refunded." });
      }
    }
    const status = decision === "REFUND" ? "REFUNDED" : "REJECTED";
    await this.prisma.dispute.update({ where: { id: disputeId }, data: { status, resolution: note, resolvedById: admin.id, resolvedAt: new Date() } });
    await this.audit.record({ actorId: admin.id, action: `dispute.${decision.toLowerCase()}`, targetType: "DISPUTE", targetId: disputeId, reason: note, metadata: { bookingId: dispute.bookingId } });
    for (const [userId, role] of [
      [dispute.learnerId, "LEARNER"],
      [dispute.booking.tutorProfile.userId, "TUTOR"],
    ] as const) {
      await this.notifications.notify({ userId, category: "REQUESTED", kind: "dispute.resolved", payload: { bookingId: dispute.bookingId, decision, note, role, manual: decision === "REFUND" && !!dispute.booking.order && refundsByHand(dispute.booking.order.provider) } });
    }
    // A rejection lets the earning go on the next sweep (now, if the hold has passed).
    if (decision === "REJECT") await this.payments.sweep();
    return { status };
  }
}
