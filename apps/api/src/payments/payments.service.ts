import { Inject, Injectable, Logger, NotFoundException, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import type { InputJsonValue } from "../generated/prisma/internal/prismaNamespace";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import type { TransactionClient } from "../generated/prisma/internal/prismaNamespace";
import { AuditLogService } from "../common/audit/audit-log.service";
import { PAYMENT_PROVIDER, refundsByHand, type PaymentProvider, type VerifiedEvent } from "./payment-provider";
import { paymentRows, paymentSettings, premiumRows, refundRows, type LedgerRow, type Split } from "./payments.rules";
import { grantPremiumInTransaction } from "../premium/premium-grant";

type OrderRow = { id: string; amountVnd: number; commissionBps: number; commissionVnd: number; tutorEarningVnd: number; tutorProfileId: string | null; testMode: boolean; product: "TUTOR_LESSON" | "PREMIUM" };

export type Tx = TransactionClient;
type Outcome = {
  status: "applied" | "ignored";
  unapplied?: { reason: string; amountVnd: number; learnerId: string | null };
  confirmed?: { bookingId: string; startsAt: string; learnerId: string; tutorUserId: string };
  refund?: { orderId: string; learnerId: string | null; amountVnd: number; stage: "reversed" | "settled" | "pending" | "none"; product: "TUTOR_LESSON" | "PREMIUM" };
  /** PREM-01: a Premium grant was written in this transaction. */
  premium?: { learnerId: string; premiumUntil: string; days: number; amountVnd: number };
};

const ORDER_LIST_SELECT = {
          id: true,
          status: true,
          amountVnd: true,
          commissionBps: true,
          commissionVnd: true,
          tutorEarningVnd: true,
          testMode: true,
          product: true,
          provider: true,
          createdAt: true,
          paidAt: true,
          refundedAt: true,
          manualRefundDueAt: true,
          manualRefundDoneAt: true,
          refundPendingAt: true,
          // The provider's transaction id, for matching against the bank statement.
          events: { select: { eventId: true }, orderBy: { receivedAt: "desc" }, take: 1 },
          learner: { select: { displayName: true, email: true } },
          booking: { select: { startsAt: true, status: true, learner: { select: { displayName: true, email: true } }, tutorProfile: { select: { user: { select: { displayName: true } } } } } },
} as const;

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
    private readonly audit: AuditLogService,
    @Inject(PAYMENT_PROVIDER) readonly provider: PaymentProvider,
  ) {}

  onModuleInit() {
    this.sweepTimer = setInterval(() => void this.sweep().catch((error: unknown) => this.log.warn(`Sweep failed: ${String(error)}`)), 60_000);
    this.sweepTimer.unref?.();
  }

  onModuleDestroy() {
    if (this.sweepTimer) clearInterval(this.sweepTimer);
  }

  /** A provider's webhook: credentials first, then the event, at most once. */
  async handleWebhook(headers: Record<string, string | string[] | undefined>, rawBody: string): Promise<{ status: "applied" | "duplicate" | "ignored" }> {
    const event = this.provider.verifyWebhook(headers, rawBody);
    // Authentic, but nothing to apply (money going out, a test send).
    if (!event) return { status: "ignored" };
    return this.applyEvent(event, rawBody);
  }

  /**
   * The event is stored and applied in ONE transaction: if applying fails, the event row goes with it and the
   * provider's retry can apply it; a true duplicate (same transaction id) is recognised by the unique key.
   */
  private async applyEvent(event: VerifiedEvent, rawBody: string): Promise<{ status: "applied" | "duplicate" | "ignored" }> {
    const references = (event.references ?? [event.reference]).filter(Boolean);
    let outcome: Outcome;
    try {
      outcome = await this.prisma.$transaction((tx) => this.applyInTransaction(tx, event, references, rawBody));
    } catch (error) {
      if ((error as { code?: string }).code === "P2002") return { status: "duplicate" };
      throw error;
    }
    // Everything below is after the commit: the money is already recorded, so a failure here must not turn the webhook into a 5xx.
    const manual = refundsByHand(this.provider.name);
    if (outcome.unapplied) {
      const { reason, amountVnd, learnerId } = outcome.unapplied;
      await this.tell("unapplied (admins)", () => this.notifyAdmins("payment.unapplied", { reason, amountVnd }));
      if (learnerId) await this.tell("unapplied (learner)", () => this.notifications.notify({ userId: learnerId, category: "REQUESTED", kind: "payment.unapplied", payload: { reason, amountVnd, role: "LEARNER" } }));
    }
    if (outcome.confirmed) {
      const { bookingId, startsAt, learnerId, tutorUserId } = outcome.confirmed;
      const payload = { bookingId, startsAt };
      // TUT-04: tell the learner when the tutor's lesson room is already there.
      const room = await this.prisma.tutorProfile.findUnique({ where: { userId: tutorUserId }, select: { defaultMeetingUrl: true } }).catch(() => null);
      await this.tell("booking confirmed (learner)", () => this.notifications.notify({ userId: learnerId, category: "REQUESTED", kind: "booking.confirmed", payload: { ...payload, role: "LEARNER", hasMeetingLink: !!room?.defaultMeetingUrl } }));
      await this.tell("booking confirmed (tutor)", () => this.notifications.notify({ userId: tutorUserId, category: "REQUESTED", kind: "booking.confirmed", payload: { ...payload, role: "TUTOR" } }));
    }
    if (outcome.premium) {
      const { learnerId, premiumUntil, days, amountVnd } = outcome.premium;
      await this.tell("premium activated (learner)", () => this.notifications.notify({ userId: learnerId, category: "REQUESTED", kind: "premium.activated", payload: { premiumUntil, days, amountVnd } }));
    }
    if (outcome.refund) {
      // Money for an order that expired, was cancelled, or lost its booking is real money: it was taken in and the refund
      // was recorded in the same transaction (reversed at once, or flagged as pending); here the refund is finished.
      await this.finishRefund(outcome.refund.orderId, outcome.refund.stage);
      const { learnerId, amountVnd, product } = outcome.refund;
      if (learnerId) await this.tell("late refund (learner)", () => this.notifications.notify({ userId: learnerId, category: "REQUESTED", kind: "payment.refunded", payload: { reason: "late", amountVnd, manual, product } }));
    }
    return { status: outcome.status };
  }

  /** PAY-04: stops an unpaid checkout from being paid, best-effort and in the background; a failure is only logged. */
  cancelCheckout(providerName: string, reference: string | null | undefined): void {
    if (!reference || providerName !== this.provider.name || !this.provider.cancelCheckout) return;
    void this.provider
      .cancelCheckout(reference)
      .then(() => this.log.log(`Cancelled the ${providerName} payment link of an ended hold (reference ${reference})`))
      .catch((error: unknown) => this.log.warn(`Could not cancel the checkout of an ended hold: ${String(error)}`));
  }

  /** A notification or a similar side effect after a commit: logged when it fails, never fatal. */
  private async tell(label: string, action: () => Promise<unknown>): Promise<void> {
    try {
      await action();
    } catch (error) {
      this.log.warn(`Could not send ${label}: ${String(error)}`);
    }
  }

  /** A test-mode order of a provider that is not the running one (seed, old mock): nothing to call and no real money to return. */
  private isLocalTestOrder(order: { testMode: boolean; provider: string }): boolean {
    return order.testMode && !refundsByHand(order.provider) && order.provider !== this.provider.name;
  }

  /**
   * The refund bookkeeping, inside the caller's transaction (so it is atomic with the payment or the cancellation).
   * A bank transfer is reversed at once and marked for an admin to send back (manualRefundDueAt); any other provider
   * is flagged (refundPendingAt) until the provider refund succeeds, so a crash cannot leave it forgotten.
   */
  async recordRefundInTransaction(tx: Tx, orderId: string): Promise<"reversed" | "settled" | "pending" | "none"> {
    const order = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
    const now = new Date();
    if (this.isLocalTestOrder(order)) {
      // Test money from a provider that is not running (demo seed, old dev mock): no gateway, no real money. Reverse at once.
      const claimed = await tx.order.updateMany({ where: { id: order.id, status: "PAID", releasedAt: null }, data: { status: "REFUNDED", refundedAt: now, refundPendingAt: null } });
      if (claimed.count === 0) return "none";
      await tx.ledgerEntry.createMany({ data: this.rowsFor(order, this.reversalRows(order)) });
      return "settled";
    }
    if (refundsByHand(order.provider)) {
      const claimed = await tx.order.updateMany({ where: { id: order.id, status: "PAID", releasedAt: null }, data: { status: "REFUNDED", refundedAt: now, manualRefundDueAt: now } });
      if (claimed.count === 0) return "none";
      await tx.ledgerEntry.createMany({ data: this.rowsFor(order, this.reversalRows(order)) });
      return "reversed";
    }
    const flagged = await tx.order.updateMany({ where: { id: order.id, status: "PAID", releasedAt: null, refundPendingAt: null }, data: { refundPendingAt: now } });
    return flagged.count === 1 ? "pending" : "none";
  }

  /** After the commit of recordRefundInTransaction: tell the admins of a manual refund, or make the provider refund (retried by the sweep if it fails). */
  async finishRefund(orderId: string, stage: "reversed" | "settled" | "pending" | "none"): Promise<void> {
    if (stage === "reversed") {
      const order = await this.prisma.order.findUnique({ where: { id: orderId }, select: { amountVnd: true } });
      this.log.warn(`Order ${orderId} needs a manual bank refund.`);
      await this.tell("manual refund (admins)", () => this.notifyAdmins("payment.manual_refund", { orderId, amountVnd: order?.amountVnd ?? 0 }));
    } else if (stage === "pending") {
      try {
        await this.refund(orderId);
      } catch (error) {
        this.log.error(`Refund of order ${orderId} failed and stays pending (the sweep retries it): ${String(error)}`);
        await this.tell("refund pending (admins)", () => this.notifyAdmins("payment.unapplied", { reason: "LATE_REFUND_PENDING", amountVnd: 0 }));
      }
    }
  }

  private async applyInTransaction(tx: Tx, event: VerifiedEvent, references: string[], rawBody: string): Promise<Outcome> {
    // Real money is never dropped silently: what cannot be applied is kept for an admin (PaymentEvent.unappliedReason).
    const reconcile = this.provider.manualRefund;
    const found = references.length ? await tx.order.findMany({ where: { providerReference: { in: references }, provider: this.provider.name }, include: { booking: { select: { id: true, status: true, learnerId: true, startsAt: true, tutorProfile: { select: { userId: true } } } } } }) : [];
    // Several codes in one memo: the first one written wins.
    const order = [...found].sort((a, b) => references.indexOf(a.providerReference ?? "") - references.indexOf(b.providerReference ?? ""))[0] ?? null;
    const stored = await tx.paymentEvent.create({
      data: { provider: this.provider.name, eventId: event.eventId, orderId: order?.id ?? null, type: event.type, payload: JSON.parse(rawBody) as InputJsonValue, amountVnd: event.type === "UNREADABLE" ? null : event.amountVnd },
    });
    const unapplied = async (reason: string, noLearner = false): Promise<Outcome> => {
      this.log.error(`Payment event ${event.eventId} (${event.amountVnd} VND) not applied: ${reason}${order ? ` (order ${order.id})` : ""}.`);
      if (!reconcile) return { status: "ignored" };
      await tx.paymentEvent.update({ where: { id: stored.id }, data: { unappliedReason: reason } });
      return { status: "ignored", unapplied: { reason, amountVnd: event.amountVnd, learnerId: noLearner ? null : (order?.booking?.learnerId ?? order?.learnerId ?? null) } };
    };
    if (event.type === "UNREADABLE") return unapplied("UNREADABLE");
    if (!order) return unapplied("UNKNOWN_CODE");
    if (event.amountVnd !== order.amountVnd) return unapplied("AMOUNT_MISMATCH");
    const booking = order.booking;

    // A failure only matters while the order still waits for money.
    if (event.type === "FAILED") {
      const claimed = await tx.order.updateMany({ where: { id: order.id, status: "PENDING" }, data: { status: "CANCELLED" } });
      if (claimed.count === 0) return { status: "ignored" };
      if (booking) await tx.booking.updateMany({ where: { id: booking.id, status: "PENDING_PAYMENT" }, data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: "payment-failed" } });
      return { status: "applied" };
    }

    // PREM-01: a Premium order has no learner left to give Premium to (the account was deleted): kept for an admin.
    const premium = order.product === "PREMIUM";
    if (premium && !order.learnerId) return unapplied("NO_LEARNER", true);
    // Canonical lock order everywhere (webhook, checkout, coach): the User row first, then the Order rows. Checkout locks
    // the learner and then changes their PENDING orders; taking the Order claim first here would deadlock against it.
    if (premium) {
      const locked = await tx.$queryRaw<unknown[]>`SELECT 1 FROM "User" WHERE id = ${order.learnerId as string}::uuid FOR UPDATE`;
      // The learner was deleted between the read and the lock: nobody to give Premium to (a grant would fail on its foreign key). Kept for an admin.
      if (!locked || locked.length === 0) return unapplied("NO_LEARNER", true);
    }

    // Money: the order moves only from a state that still expects it. Anything else (already paid or refunded) is
    // a second payment for the same order: kept for an admin, never added to the ledger twice.
    // The status read above is not locked: a sweep or a newer checkout can change it before this claim. So for Premium the
    // claim itself decides, in two steps: only a claim that really moved a PENDING order may grant; a claim that moved an
    // EXPIRED/CANCELLED one is a late payment (refund path, no grant).
    let wasPending = order.status === "PENDING";
    let claimedCount: number;
    if (premium) {
      const first = await tx.order.updateMany({ where: { id: order.id, status: "PENDING" }, data: { status: "PAID", paidAt: new Date() } });
      wasPending = first.count === 1;
      claimedCount = first.count;
      if (claimedCount === 0) claimedCount = (await tx.order.updateMany({ where: { id: order.id, status: { in: ["EXPIRED", "CANCELLED"] } }, data: { status: "PAID", paidAt: new Date() } })).count;
    } else {
      claimedCount = (await tx.order.updateMany({ where: { id: order.id, status: { in: ["PENDING", "EXPIRED", "CANCELLED"] } }, data: { status: "PAID", paidAt: new Date() } })).count;
    }
    if (claimedCount === 0) return unapplied("ALREADY_SETTLED");
    await tx.ledgerEntry.createMany({ data: this.rowsFor(order, premium ? premiumRows(order.amountVnd) : paymentRows(splitOf(order))) });
    // PREM-01: Premium is granted ONLY for an order that was still PENDING when the money arrived and whose amount is exact
    // (checked above). A payment on an order that already EXPIRED or was CANCELLED (a lapsed or superseded link) falls through
    // to the refund below, exactly like a late booking payment: no grant, flagged for a manual refund. This branch comes
    // BEFORE the "no booking" refund so a normal Premium payment is never refunded.
    if (premium && wasPending && order.learnerId) {
      const period = await grantPremiumInTransaction(tx, order.learnerId, order.id, order.premiumDays ?? 0, new Date());
      return { status: "applied", premium: { learnerId: order.learnerId, premiumUntil: period.endsAt.toISOString(), days: order.premiumDays ?? 0, amountVnd: order.amountVnd } };
    }
    if (booking && order.status === "PENDING") {
      const confirmed = await tx.booking.updateMany({ where: { id: booking.id, status: "PENDING_PAYMENT" }, data: { status: "CONFIRMED" } });
      if (confirmed.count === 1) return { status: "applied", confirmed: { bookingId: booking.id, startsAt: booking.startsAt.toISOString(), learnerId: booking.learnerId, tutorUserId: booking.tutorProfile.userId } };
    }
    // No lesson to confirm: the money is taken in and the refund is recorded in this same transaction, so it cannot be forgotten.
    const stage = await this.recordRefundInTransaction(tx, order.id);
    return { status: "applied", refund: { orderId: order.id, learnerId: booking?.learnerId ?? order.learnerId ?? null, amountVnd: order.amountVnd, stage, product: order.product } };
  }

  private async notifyAdmins(kind: "payment.manual_refund" | "payment.unapplied", payload: Record<string, unknown>) {
    const admins = await this.prisma.user.findMany({ where: { role: "ADMIN" }, select: { id: true } });
    for (const admin of admins) await this.notifications.notify({ userId: admin.id, category: "REQUESTED", kind, payload: { ...payload, role: "ADMIN" } });
  }

  /**
   * Gives a paid order back in full: the provider refund, then reversing ledger rows. Never once the earning is released.
   * A bank transfer cannot be sent back through an API (PAY-03): the ledger is reversed at once, the order is marked
   * for an admin to refund by hand (manualRefundDueAt), and the admins are told. Which way is decided by the order's
   * own provider, not by whichever provider the server runs now.
   */
  async refund(orderId: string): Promise<boolean> {
    const order = await this.prisma.order.findUniqueOrThrow({ where: { id: orderId } });
    if (order.status !== "PAID" || !order.providerReference || order.releasedAt) return false;
    const now = new Date();
    const manual = refundsByHand(order.provider);
    if (!manual && !this.isLocalTestOrder(order)) await this.provider.refund({ reference: order.providerReference, amountVnd: order.amountVnd });
    const done = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.order.updateMany({ where: { id: order.id, status: "PAID", releasedAt: null }, data: { status: "REFUNDED", refundedAt: now, refundPendingAt: null, ...(manual ? { manualRefundDueAt: now } : {}) } });
      if (claimed.count === 0) return false;
      await tx.ledgerEntry.createMany({ data: this.rowsFor(order, this.reversalRows(order)) });
      return true;
    });
    if (done && manual) {
      this.log.warn(`Order ${order.id} (${order.amountVnd} VND) needs a manual bank refund.`);
      await this.tell("manual refund (admins)", () => this.notifyAdmins("payment.manual_refund", { orderId: order.id, amountVnd: order.amountVnd }));
    }
    return done;
  }

  /** An admin has sent the money back by bank transfer: record it once, and who did it. */
  async markManualRefundDone(adminId: string, orderId: string): Promise<{ manualRefundDoneAt: string }> {
    const claimed = await this.prisma.order.updateMany({ where: { id: orderId, manualRefundDueAt: { not: null }, manualRefundDoneAt: null }, data: { manualRefundDoneAt: new Date(), manualRefundDoneById: adminId } });
    const order = await this.prisma.order.findUnique({ where: { id: orderId }, select: { manualRefundDueAt: true, manualRefundDoneAt: true } });
    if (!order?.manualRefundDueAt || !order.manualRefundDoneAt) throw new NotFoundException({ code: "NO_MANUAL_REFUND", message: "This order has no manual refund to record." });
    if (claimed.count === 1) {
      // PAY-07: only the call that claimed it tells the learner, so marking it twice cannot notify twice. The notice goes first: the money is sent, a failing audit write must not hide that from the learner.
      await this.tell("refund sent (learner)", async () => {
        const paid = await this.prisma.order.findUnique({ where: { id: orderId }, select: { amountVnd: true, learnerId: true, booking: { select: { learnerId: true, startsAt: true } } } });
        const learnerId = paid?.learnerId ?? paid?.booking?.learnerId;
        if (paid && learnerId) await this.notifications.notify({ userId: learnerId, category: "REQUESTED", kind: "payment.refund_sent", payload: { amountVnd: paid.amountVnd, ...(paid.booking ? { startsAt: paid.booking.startsAt.toISOString() } : {}) } });
      });
      await this.audit.record({ actorId: adminId, action: "payment.manual_refund_done", targetType: "ORDER", targetId: orderId });
    }
    return { manualRefundDoneAt: order.manualRefundDoneAt.toISOString() };
  }

  /** An admin has dealt with money that arrived and could not be applied (returned it, or sorted it out): record it once, and who did it. */
  async resolveUnapplied(adminId: string, eventId: string): Promise<{ resolvedAt: string }> {
    const claimed = await this.prisma.paymentEvent.updateMany({ where: { id: eventId, unappliedReason: { not: null }, resolvedAt: null }, data: { resolvedAt: new Date(), resolvedById: adminId } });
    const event = await this.prisma.paymentEvent.findUnique({ where: { id: eventId }, select: { unappliedReason: true, resolvedAt: true, eventId: true, amountVnd: true } });
    if (!event?.unappliedReason || !event.resolvedAt) throw new NotFoundException({ code: "NO_UNAPPLIED_PAYMENT", message: "No unapplied payment to resolve." });
    if (claimed.count === 1) await this.audit.record({ actorId: adminId, action: "payment.unapplied_resolved", targetType: "PAYMENT_EVENT", targetId: eventId, metadata: { reason: event.unappliedReason, transactionId: event.eventId, amountVnd: event.amountVnd } });
    return { resolvedAt: event.resolvedAt.toISOString() };
  }

  /** The reversing rows of a paid order. A Premium order never had a tutor row, so it has none to reverse. */
  private reversalRows(order: OrderRow): LedgerRow[] {
    const rows = refundRows(splitOf(order));
    return order.product === "PREMIUM" ? rows.filter((row) => row.account !== "TUTOR") : rows;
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
    // One statement decides which holds ran out (still pending, still past their time), then their bookings follow.
    await this.prisma.$transaction(async (tx) => {
      const expired = await tx.order.updateManyAndReturn({ where: { status: "PENDING", expiresAt: { lt: now } }, data: { status: "EXPIRED" }, select: { bookingId: true, provider: true, providerReference: true } });
      const bookingIds = expired.map((order) => order.bookingId).filter((id): id is string => Boolean(id));
      if (bookingIds.length) await tx.booking.updateMany({ where: { id: { in: bookingIds }, status: "PENDING_PAYMENT" }, data: { status: "EXPIRED" } });
      return expired;
    }).then((expired) => {
      // After the commit, and never in the way of the sweep.
      for (const order of expired) this.cancelCheckout(order.provider, order.providerReference);
    });
    await this.prisma.booking.updateMany({ where: { status: "CONFIRMED", endsAt: { lt: now } }, data: { status: "COMPLETED" } });
    // PAY-02: a paid lesson that ended more than the hold ago, with no open dispute, releases the tutor’s earning.
    const cutoff = new Date(now.getTime() - this.holdHours * 3_600_000);
    // Refunds that are owed but were not made (a provider error, a crash) are retried, after a grace period for the one in flight.
    const pending = await this.prisma.order.findMany({ where: { status: "PAID", releasedAt: null, refundPendingAt: { lt: new Date(now.getTime() - 120_000) } }, select: { id: true }, take: 20 });
    for (const order of pending) {
      try {
        await this.refund(order.id);
      } catch (error) {
        this.log.warn(`Retry of refund for order ${order.id} failed: ${String(error)}`);
      }
    }
    // Never for a lesson that did not happen (an expired hold, a late payment), and never while a refund is owed. A
    // lesson the learner cancelled too late to be refunded (cancelled after it was paid) is the tutor's.
    const candidates = await this.prisma.order.findMany({
      where: { status: "PAID", releasedAt: null, refundPendingAt: null, booking: { endsAt: { lt: cutoff }, OR: [{ dispute: null }, { dispute: { status: { not: "OPEN" } } }] } },
      select: { id: true, paidAt: true, booking: { select: { status: true, cancelledAt: true } } },
    });
    const releasable = candidates.filter(
      (order) =>
        order.booking &&
        (order.booking.status === "CONFIRMED" || order.booking.status === "COMPLETED" || (order.booking.status === "CANCELLED" && order.booking.cancelledAt && order.paidAt && order.booking.cancelledAt > order.paidAt)),
    );
    if (releasable.length) await this.prisma.order.updateMany({ where: { id: { in: releasable.map((order) => order.id) }, status: "PAID", releasedAt: null, refundPendingAt: null }, data: { releasedAt: now } });
  }

  private readonly holdHours = paymentSettings(process.env).payoutHoldHours;

  /** Ledger sums by account, real and test mode kept apart. Shared by the payments page and the ADM-01 overview. */
  async ledgerTotals(): Promise<{ account: string; testMode: boolean; amountVnd: number }[]> {
    const totals = await this.prisma.ledgerEntry.groupBy({ by: ["account", "testMode"], _sum: { amountVnd: true } });
    return totals.map((row) => ({ account: row.account, testMode: row.testMode, amountVnd: row._sum.amountVnd ?? 0 }));
  }

  /** Admin overview: money by account (real and test kept apart) and the latest orders. */
  async overview() {
    const [totals, orders, unapplied] = await Promise.all([
      this.ledgerTotals(),
      // The latest 50, plus every refund still owed however old, so the admin's "to refund" list is never cut short.
      Promise.all([
        this.prisma.order.findMany({ orderBy: { createdAt: "desc" }, take: 50, select: ORDER_LIST_SELECT }),
        this.prisma.order.findMany({ where: { manualRefundDueAt: { not: null }, manualRefundDoneAt: null }, orderBy: { createdAt: "desc" }, select: ORDER_LIST_SELECT }),
      ]).then(([latest, owed]) => {
        const seen = new Set(latest.map((order) => order.id));
        return [...latest, ...owed.filter((order) => !seen.has(order.id))].sort((x, y) => y.createdAt.getTime() - x.createdAt.getTime());
      }),
      // PAY-03: money that arrived and could not be applied; unresolved first.
      this.prisma.paymentEvent.findMany({
        where: { unappliedReason: { not: null } },
        orderBy: [{ resolvedAt: { sort: "asc", nulls: "first" } }, { receivedAt: "desc" }],
        take: 50,
        select: { id: true, provider: true, eventId: true, orderId: true, unappliedReason: true, amountVnd: true, payload: true, receivedAt: true, resolvedAt: true },
      }),
    ]);
    return {
      unapplied: unapplied.map((item) => {
        const body = (item.payload ?? {}) as Record<string, unknown>;
        const payosData = (body.data && typeof body.data === "object" ? body.data : {}) as Record<string, unknown>;
        return {
          id: item.id,
          provider: item.provider,
          transactionId: item.eventId,
          orderId: item.orderId,
          reason: item.unappliedReason,
          amountVnd: item.amountVnd ?? (typeof body.transferAmount === "number" ? body.transferAmount : typeof payosData.amount === "number" ? payosData.amount : null),
          // payOS keeps the memo in `data.description`; `content` and `transferAmount` are how old PAY-03 (SePay) rows were stored.
          memo: typeof body.content === "string" ? body.content.slice(0, 300) : typeof payosData.description === "string" ? payosData.description.slice(0, 300) : null,
          receivedAt: item.receivedAt.toISOString(),
          resolvedAt: item.resolvedAt?.toISOString() ?? null,
        };
      }),
      totals,
      orders: orders.map(({ events, ...order }) => ({
        ...order,
        transactionId: events[0]?.eventId ?? null,
        manualRefundDueAt: order.manualRefundDueAt?.toISOString() ?? null,
        manualRefundDoneAt: order.manualRefundDoneAt?.toISOString() ?? null,
        refundPendingAt: order.refundPendingAt?.toISOString() ?? null,
        createdAt: order.createdAt.toISOString(),
        paidAt: order.paidAt?.toISOString() ?? null,
        refundedAt: order.refundedAt?.toISOString() ?? null,
        // PAY-07: who to pay back (admin-only route).
        learner: order.learner ?? (order.booking ? order.booking.learner : null),
        booking: order.booking ? { startsAt: order.booking.startsAt.toISOString(), status: order.booking.status, tutor: { displayName: order.booking.tutorProfile.user.displayName } } : null,
      })),
    };
  }
}
