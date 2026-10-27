import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import type { InputJsonValue } from "../generated/prisma/internal/prismaNamespace";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { PAYMENT_PROVIDER, type PaymentProvider, type VerifiedEvent } from "./payment-provider";
import { paymentRows, paymentSettings, refundRows, type LedgerRow, type Split } from "./payments.rules";

type OrderRow = { id: string; amountVnd: number; commissionBps: number; commissionVnd: number; tutorEarningVnd: number; tutorProfileId: string | null; testMode: boolean };

const splitOf = (order: OrderRow): Split => ({ amountVnd: order.amountVnd, commissionBps: order.commissionBps, commissionVnd: order.commissionVnd, tutorEarningVnd: order.tutorEarningVnd });

/**
 * PAY-01 — what happens to money: a verified provider event moves an order
 * and its booking, and writes ledger rows; a refund writes reversing rows.
 * Every event is stored once (PaymentEvent's unique key), so a webhook that
 * arrives twice is acknowledged and ignored.
 */
@Injectable()
export class PaymentsService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger("Payments");
  private sweepTimer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    @Inject(PAYMENT_PROVIDER) readonly provider: PaymentProvider,
  ) {}

  onModuleInit() {
    this.sweepTimer = setInterval(() => void this.sweep().catch((error: unknown) => this.log.warn(`Sweep failed: ${String(error)}`)), 60_000);
    this.sweepTimer.unref?.();
  }

  onModuleDestroy() {
    if (this.sweepTimer) clearInterval(this.sweepTimer);
  }

  /** A provider's webhook: signature first, then the event, at most once. */
  async handleWebhook(headers: Record<string, string | string[] | undefined>, rawBody: string): Promise<{ status: "applied" | "duplicate" | "ignored" }> {
    const event = this.provider.verifyWebhook(headers, rawBody);
    return this.applyEvent(event, rawBody);
  }

  private async applyEvent(event: VerifiedEvent, rawBody: string): Promise<{ status: "applied" | "duplicate" | "ignored" }> {
    const order = await this.prisma.order.findUnique({ where: { providerReference: event.reference }, include: { booking: { select: { id: true, status: true, learnerId: true, startsAt: true, tutorProfile: { select: { userId: true } } } } } });
    try {
      await this.prisma.paymentEvent.create({
        data: { provider: this.provider.name, eventId: event.eventId, orderId: order?.id ?? null, type: event.type, payload: JSON.parse(rawBody) as InputJsonValue },
      });
    } catch (error) {
      if ((error as { code?: string }).code === "P2002") return { status: "duplicate" };
      throw error;
    }
    if (!order) {
      this.log.warn(`Payment event for an unknown reference ${event.reference}`);
      return { status: "ignored" };
    }
    if (event.amountVnd !== order.amountVnd) {
      this.log.error(`Payment event amount ${event.amountVnd} does not match order ${order.id} (${order.amountVnd}); not applied.`);
      return { status: "ignored" };
    }
    // Already settled (paid or refunded): nothing more to do.
    if (order.status === "PAID" || order.status === "REFUNDED") return { status: "ignored" };
    // A failure only matters while the order still waits for money.
    if (event.type === "FAILED" && order.status !== "PENDING") return { status: "ignored" };

    if (event.type === "FAILED") {
      await this.prisma.$transaction([
        this.prisma.order.update({ where: { id: order.id }, data: { status: "CANCELLED" } }),
        ...(order.booking?.status === "PENDING_PAYMENT"
          ? [this.prisma.booking.update({ where: { id: order.booking.id }, data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: "payment-failed" } })]
          : []),
      ]);
      return { status: "applied" };
    }

    const booking = order.booking;
    if (order.status === "PENDING" && booking && booking.status === "PENDING_PAYMENT") {
      await this.prisma.$transaction([
        this.prisma.order.update({ where: { id: order.id }, data: { status: "PAID", paidAt: new Date() } }),
        this.prisma.booking.update({ where: { id: booking.id }, data: { status: "CONFIRMED" } }),
        this.prisma.ledgerEntry.createMany({ data: this.rowsFor(order, paymentRows(splitOf(order))) }),
      ]);
      const payload = { bookingId: booking.id, startsAt: booking.startsAt.toISOString() };
      await this.notifications.notify({ userId: booking.learnerId, category: "REQUESTED", kind: "booking.confirmed", payload: { ...payload, role: "LEARNER" } });
      await this.notifications.notify({ userId: booking.tutorProfile.userId, category: "REQUESTED", kind: "booking.confirmed", payload: { ...payload, role: "TUTOR" } });
      return { status: "applied" };
    }

    // Money for an order that expired, was cancelled, or lost its booking: it is
    // real money, so it is taken in and given straight back, never dropped.
    await this.prisma.$transaction([
      this.prisma.order.update({ where: { id: order.id }, data: { status: "PAID", paidAt: new Date() } }),
      this.prisma.ledgerEntry.createMany({ data: this.rowsFor(order, paymentRows(splitOf(order))) }),
    ]);
    await this.refund(order.id);
    if (booking) await this.notifications.notify({ userId: booking.learnerId, category: "REQUESTED", kind: "payment.refunded", payload: { reason: "late", amountVnd: order.amountVnd } });
    return { status: "applied" };
  }

  /** Gives a paid order back in full: the provider refund, then reversing ledger rows. Never once the earning is released. */
  async refund(orderId: string): Promise<boolean> {
    const order = await this.prisma.order.findUniqueOrThrow({ where: { id: orderId } });
    if (order.status !== "PAID" || !order.providerReference || order.releasedAt) return false;
    await this.provider.refund({ reference: order.providerReference, amountVnd: order.amountVnd });
    await this.prisma.$transaction([
      this.prisma.order.update({ where: { id: order.id }, data: { status: "REFUNDED", refundedAt: new Date() } }),
      this.prisma.ledgerEntry.createMany({ data: this.rowsFor(order, refundRows(splitOf(order))) }),
    ]);
    return true;
  }

  private rowsFor(order: OrderRow, rows: LedgerRow[]) {
    return rows.map((row) => ({ orderId: order.id, account: row.account, type: row.type, amountVnd: row.amountVnd, tutorProfileId: order.tutorProfileId, testMode: order.testMode }));
  }

  /**
   * Housekeeping, every minute and before anything reads slots: holds past
   * their time are released (order and booking EXPIRED), and confirmed
   * lessons that have ended become COMPLETED.
   */
  async sweep(now: Date = new Date()): Promise<void> {
    const stale = await this.prisma.order.findMany({ where: { status: "PENDING", expiresAt: { lt: now } }, select: { id: true, bookingId: true } });
    if (stale.length) {
      await this.prisma.$transaction([
        this.prisma.order.updateMany({ where: { id: { in: stale.map((order) => order.id) }, status: "PENDING" }, data: { status: "EXPIRED" } }),
        this.prisma.booking.updateMany({ where: { id: { in: stale.map((order) => order.bookingId).filter((id): id is string => Boolean(id)) }, status: "PENDING_PAYMENT" }, data: { status: "EXPIRED" } }),
      ]);
    }
    await this.prisma.booking.updateMany({ where: { status: "CONFIRMED", endsAt: { lt: now } }, data: { status: "COMPLETED" } });
    // PAY-02: a paid lesson that ended more than the hold ago, with no open dispute, releases the tutor’s earning.
    const cutoff = new Date(now.getTime() - this.holdHours * 3_600_000);
    await this.prisma.order.updateMany({
      where: { status: "PAID", releasedAt: null, booking: { endsAt: { lt: cutoff }, OR: [{ dispute: null }, { dispute: { status: { not: "OPEN" } } }] } },
      data: { releasedAt: now },
    });
  }

  private readonly holdHours = paymentSettings(process.env).payoutHoldHours;

  /** Admin overview: money by account (real and test kept apart) and the latest orders. */
  async overview() {
    const [totals, orders] = await Promise.all([
      this.prisma.ledgerEntry.groupBy({ by: ["account", "testMode"], _sum: { amountVnd: true } }),
      this.prisma.order.findMany({
        orderBy: { createdAt: "desc" },
        take: 50,
        select: {
          id: true,
          status: true,
          amountVnd: true,
          commissionBps: true,
          commissionVnd: true,
          tutorEarningVnd: true,
          testMode: true,
          provider: true,
          createdAt: true,
          paidAt: true,
          refundedAt: true,
          booking: { select: { startsAt: true, status: true } },
        },
      }),
    ]);
    return {
      totals: totals.map((row) => ({ account: row.account, testMode: row.testMode, amountVnd: row._sum.amountVnd ?? 0 })),
      orders: orders.map((order) => ({
        ...order,
        createdAt: order.createdAt.toISOString(),
        paidAt: order.paidAt?.toISOString() ?? null,
        refundedAt: order.refundedAt?.toISOString() ?? null,
        booking: order.booking ? { startsAt: order.booking.startsAt.toISOString(), status: order.booking.status } : null,
      })),
    };
  }
}
