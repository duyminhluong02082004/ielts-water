import { ConflictException, ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException, UnprocessableEntityException } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/current-user";
import { toAuthor } from "../community/community.service";
import { NotificationsService } from "../notifications/notifications.service";
import { PayosApiError, PaymentsUnavailableError, refundsByHand } from "../payments/payment-provider";
import { canOpenDispute, paymentSettings, refundOnCancel, releaseAt, splitAmount, type CancelledBy, type PaymentSettings } from "../payments/payments.rules";
import { PaymentsService } from "../payments/payments.service";
import { PrismaService } from "../prisma/prisma.service";
import { assertNoContactInfo } from "../tutors/contact-guard";
import { dayBounds, dayKey, dayOffProblem } from "./days-off.rules";
import { effectiveMeetingUrl, parseMeetingUrl } from "./meeting-link.rules";
import { REVIEW_WINDOW_DAYS } from "./reviews.service";
import { overlapping, upcomingSlots, type WeeklySlot } from "./slots.rules";

const authorSelect = { id: true, displayName: true, avatarKey: true, avatarUpdatedAt: true, createdAt: true } as const;

/** Thrown inside the cancel transaction to roll it back when a payment or a sweep changed the booking first. */
class BookingChanged extends Error {}

/**
 * TUT-02 — a tutor's weekly availability, the slots a learner can book, the
 * booking itself (held while it is paid), cancelling it, and what each side
 * sees afterwards. Money moves only in PaymentsService.
 */
@Injectable()
export class BookingsService {
  readonly settings: PaymentSettings = paymentSettings(process.env);

  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
    private readonly notifications: NotificationsService,
  ) {}

  // ---- availability -----------------------------------------------------------

  private async ownProfile(userId: string) {
    const profile = await this.prisma.tutorProfile.findUnique({ where: { userId }, select: { id: true, status: true, timeZone: true, hourlyRateVnd: true, defaultMeetingUrl: true } });
    if (!profile) throw new NotFoundException({ code: "NO_TUTOR_PROFILE", message: "Apply as a tutor first." });
    return profile;
  }

  async getAvailability(user: AuthenticatedUser) {
    const profile = await this.ownProfile(user.id);
    const slots = await this.prisma.tutorAvailability.findMany({ where: { profileId: profile.id }, orderBy: [{ weekday: "asc" }, { startMinute: "asc" }], select: { weekday: true, startMinute: true, durationMinutes: true } });
    return { timeZone: profile.timeZone, slots };
  }

  async setAvailability(user: AuthenticatedUser, slots: WeeklySlot[]) {
    const profile = await this.ownProfile(user.id);
    if (overlapping(slots)) throw new UnprocessableEntityException({ code: "OVERLAPPING_SLOTS", message: "Two slots on the same day overlap." });
    await this.prisma.$transaction([
      this.prisma.tutorAvailability.deleteMany({ where: { profileId: profile.id } }),
      this.prisma.tutorAvailability.createMany({ data: slots.map((slot) => ({ profileId: profile.id, ...slot })) }),
    ]);
    return this.getAvailability(user);
  }

  // ---- days off (TUT-05) ------------------------------------------------------------

  private async approvedOwnProfile(userId: string) {
    const profile = await this.ownProfile(userId);
    if (profile.status !== "APPROVED") throw new ForbiddenException({ code: "TUTOR_NOT_APPROVED", message: "Only an approved tutor can set days off." });
    return profile;
  }

  private dayOffView(row: { date: Date; reason: string | null }) {
    return { date: row.date.toISOString().slice(0, 10), reason: row.reason };
  }

  async listDaysOff(user: AuthenticatedUser, now: Date = new Date()) {
    const profile = await this.approvedOwnProfile(user.id);
    const today = new Date(`${dayKey(now, profile.timeZone)}T00:00:00Z`);
    const rows = await this.prisma.tutorDayOff.findMany({ where: { tutorProfileId: profile.id, date: { gte: today } }, orderBy: { date: "asc" }, select: { date: true, reason: true } });
    return { timeZone: profile.timeZone, days: rows.map((row) => this.dayOffView(row)) };
  }

  /**
   * Blocks whole days, all or nothing. A day that already has a live booking
   * (held or confirmed) is refused: nothing is cancelled for the tutor.
   */
  async addDaysOff(user: AuthenticatedUser, dates: string[], reason: string | undefined, now: Date = new Date()) {
    const profile = await this.approvedOwnProfile(user.id);
    for (const date of dates) {
      const problem = dayOffProblem(date, now, profile.timeZone);
      if (problem === "PAST_DATE") throw new UnprocessableEntityException({ code: "PAST_DATE", message: "Cannot block a day that has already passed.", details: { date } });
      if (problem === "TOO_FAR") throw new UnprocessableEntityException({ code: "DATE_TOO_FAR", message: "Days off can be set up to 90 days ahead.", details: { date } });
    }
    await this.payments.sweep(now);
    // Serialized with booking on the tutor's row: a booking being created holds FOR SHARE, so either it
    // commits first (and is counted below) or it waits and then sees the day off.
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "TutorProfile" WHERE id = ${profile.id}::uuid FOR UPDATE`;
      const existing = await tx.tutorDayOff.findMany({ where: { tutorProfileId: profile.id, date: { in: dates.map((date) => new Date(`${date}T00:00:00Z`)) } }, select: { date: true } });
      if (existing.length) throw new ConflictException({ code: "DAY_ALREADY_OFF", message: "That day is already a day off.", details: { dates: existing.map((row) => row.date.toISOString().slice(0, 10)) } });
      const bounds = dates.map((date) => dayBounds(date, profile.timeZone));
      const live = await tx.booking.findMany({
        where: { tutorProfileId: profile.id, status: { in: ["PENDING_PAYMENT", "CONFIRMED"] }, startsAt: { gte: new Date(Math.min(...bounds.map((b) => b.start.getTime()))), lt: new Date(Math.max(...bounds.map((b) => b.end.getTime()))) } },
        select: { startsAt: true },
      });
      const wanted = new Set(dates);
      const counts = new Map<string, number>();
      for (const row of live) {
        const key = dayKey(row.startsAt, profile.timeZone);
        if (wanted.has(key)) counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      const conflicts = dates.filter((date) => counts.has(date)).map((date) => ({ date, count: counts.get(date) as number }));
      if (conflicts.length) {
        const [first] = conflicts;
        throw new ConflictException({ code: "DAY_HAS_BOOKINGS", message: `This day already has ${first.count} lesson(s); deal with them first.`, details: { date: first.date, count: first.count, dates: conflicts } });
      }
      await tx.tutorDayOff.createMany({ data: dates.map((date) => ({ tutorProfileId: profile.id, date: new Date(`${date}T00:00:00Z`), reason: reason?.trim() || null })) });
    });
    return this.listDaysOff(user, now);
  }

  async removeDayOff(user: AuthenticatedUser, date: string, now: Date = new Date()) {
    const profile = await this.approvedOwnProfile(user.id);
    const { count } = await this.prisma.tutorDayOff.deleteMany({ where: { tutorProfileId: profile.id, date: new Date(`${date}T00:00:00Z`) } });
    if (count === 0) throw new NotFoundException({ code: "DAY_OFF_NOT_FOUND", message: "That day is not a day off." });
    return this.listDaysOff(user, now);
  }

  // ---- slots and booking ---------------------------------------------------------

  private async bookableProfile(profileId: string) {
    const profile = await this.prisma.tutorProfile.findUnique({
      where: { id: profileId },
      select: { id: true, userId: true, status: true, timeZone: true, hourlyRateVnd: true, user: { select: { avatarKey: true, suspendedAt: true } }, availability: { select: { weekday: true, startMinute: true, durationMinutes: true } }, daysOff: { where: { date: { gte: new Date(Date.now() - 2 * 86_400_000) } }, select: { date: true } } },
    });
    // Bookable exactly when listed: approved, with a profile photo.
    if (!profile || profile.status !== "APPROVED" || !profile.user.avatarKey || profile.user.suspendedAt) throw new NotFoundException({ code: "TUTOR_NOT_FOUND", message: "Tutor not found." });
    return profile;
  }

  async slots(profileId: string, now: Date = new Date()) {
    const profile = await this.bookableProfile(profileId);
    await this.payments.sweep(now);
    const until = new Date(now.getTime() + (this.settings.bookingDays + 1) * 86_400_000);
    const live = await this.prisma.booking.findMany({ where: { tutorProfileId: profile.id, status: { in: ["PENDING_PAYMENT", "CONFIRMED"] }, startsAt: { gte: now, lte: until } }, select: { startsAt: true } });
    const slots = upcomingSlots({ weekly: profile.availability, timeZone: profile.timeZone, now, days: this.settings.bookingDays, minLeadMinutes: this.settings.minLeadMinutes, taken: live.map((row) => row.startsAt), daysOff: profile.daysOff.map((row) => row.date.toISOString().slice(0, 10)) });
    return {
      timeZone: profile.timeZone,
      hourlyRateVnd: profile.hourlyRateVnd,
      paymentsAvailable: this.payments.provider.available,
      testMode: this.payments.provider.isTestMode,
      paymentProvider: this.payments.provider.name,
      slots: slots.map((slot) => ({ startsAt: slot.startsAt.toISOString(), endsAt: slot.endsAt.toISOString() })),
    };
  }

  /**
   * Holds the slot (booking PENDING_PAYMENT) and opens a checkout. The price
   * and the commission are the server's, copied onto the order now. Two
   * learners racing for one slot: the database's partial unique index lets
   * exactly one through.
   */
  async book(user: AuthenticatedUser, profileId: string, startsAtIso: string, note: string | undefined, returnUrl: string) {
    const profile = await this.bookableProfile(profileId);
    if (profile.userId === user.id) throw new ForbiddenException({ code: "OWN_PROFILE", message: "You cannot book yourself." });
    if (!profile.hourlyRateVnd) throw new UnprocessableEntityException({ code: "NO_PRICE", message: "This tutor has not set a price yet." });
    if (!this.payments.provider.available) throw new ServiceUnavailableException({ code: "PAYMENTS_UNAVAILABLE", message: "Payments are not available yet." });
    assertNoContactInfo({ note });

    const now = new Date();
    const holdEndsAt = new Date(now.getTime() + this.settings.holdMinutes * 60_000);
    // TUT-05: a day off is refused with its own code, whatever the client sends.
    const requested = new Date(startsAtIso);
    if (profile.daysOff.some((row) => row.date.toISOString().slice(0, 10) === dayKey(requested, profile.timeZone))) throw new ConflictException({ code: "TUTOR_DAY_OFF", message: "The tutor is not teaching on that day." });
    const open = (await this.slots(profileId, now)).slots.find((slot) => slot.startsAt === new Date(startsAtIso).toISOString());
    if (!open) throw new ConflictException({ code: "SLOT_UNAVAILABLE", message: "That time is no longer available." });

    const split = splitAmount(profile.hourlyRateVnd, this.settings.commissionBps);
    let created: { bookingId: string; orderId: string };
    try {
      created = await this.prisma.$transaction(async (tx) => {
        // TUT-05: share-lock the tutor's row (days off take it exclusively), then re-check the day.
        await tx.$queryRaw`SELECT 1 FROM "TutorProfile" WHERE id = ${profile.id}::uuid FOR SHARE`;
        const startsAt = new Date(open.startsAt);
        const off = await tx.tutorDayOff.findUnique({ where: { tutorProfileId_date: { tutorProfileId: profile.id, date: new Date(`${dayKey(startsAt, profile.timeZone)}T00:00:00Z`) } }, select: { id: true } });
        if (off) throw new ConflictException({ code: "TUTOR_DAY_OFF", message: "The tutor is not teaching on that day." });
        const booking = await tx.booking.create({
          data: { tutorProfileId: profile.id, learnerId: user.id, startsAt: new Date(open.startsAt), endsAt: new Date(open.endsAt), note: note?.trim() || null },
          select: { id: true },
        });
        const order = await tx.order.create({
          data: {
            bookingId: booking.id,
            learnerId: user.id,
            tutorProfileId: profile.id,
            ...split,
            provider: this.payments.provider.name,
            testMode: this.payments.provider.isTestMode,
            expiresAt: holdEndsAt,
          },
          select: { id: true },
        });
        return { bookingId: booking.id, orderId: order.id };
      });
    } catch (error) {
      if ((error as { code?: string }).code === "P2002") throw new ConflictException({ code: "SLOT_TAKEN", message: "Someone has just booked that time." });
      throw error;
    }

    try {
      const checkout = await this.payments.provider.createCheckout({ orderId: created.orderId, amountVnd: split.amountVnd, description: "IELTS Water tutoring", returnUrl, expiresAt: holdEndsAt });
      await this.prisma.order.update({ where: { id: created.orderId }, data: { providerReference: checkout.reference } });
      return {
        ...created,
        redirectUrl: checkout.redirectUrl,
        paymentProvider: this.payments.provider.name,
        testMode: this.payments.provider.isTestMode,
        ...split,
        holdMinutes: this.settings.holdMinutes,
      };
    } catch (error) {
      // No checkout, no hold: release the slot at once.
      await this.prisma.$transaction([
        this.prisma.order.update({ where: { id: created.orderId }, data: { status: "CANCELLED" } }),
        this.prisma.booking.update({ where: { id: created.bookingId }, data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: "checkout-failed" } }),
      ]);
      // An order code that collides with an earlier order (unique providerReference) is a failed checkout too.
      const collided = (error as { code?: string }).code === "P2002";
      if (error instanceof PaymentsUnavailableError || error instanceof PayosApiError || collided) throw new ServiceUnavailableException({ code: "PAYMENTS_UNAVAILABLE", message: "Payments are not available yet." });
      throw error;
    }
  }

  // ---- after booking ---------------------------------------------------------------

  async cancel(user: AuthenticatedUser, bookingId: string, reason: string | undefined) {
    // A payment can land while we cancel: the booking update is conditional on the state we decided from; if it
    // changed (paid, expired), look again and decide again.
    const seen = { pending: false };
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const result = await this.tryCancel(user, bookingId, reason, seen);
      if (result) return result;
    }
    throw new ConflictException({ code: "BOOKING_CHANGED", message: "This booking just changed. Please try again." });
  }

  private async tryCancel(user: AuthenticatedUser, bookingId: string, reason: string | undefined, seen: { pending: boolean }) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: { order: { select: { id: true, status: true, provider: true, providerReference: true } }, tutorProfile: { select: { userId: true } } },
    });
    if (!booking) throw new NotFoundException({ code: "BOOKING_NOT_FOUND", message: "Booking not found." });
    const by: CancelledBy | null = booking.learnerId === user.id ? "LEARNER" : booking.tutorProfile.userId === user.id ? "TUTOR" : user.role === "ADMIN" ? "ADMIN" : null;
    if (!by) throw new NotFoundException({ code: "BOOKING_NOT_FOUND", message: "Booking not found." });
    if (booking.status !== "CONFIRMED" && booking.status !== "PENDING_PAYMENT") throw new ConflictException({ code: "NOT_CANCELLABLE", message: "This booking can no longer be cancelled." });
    const now = new Date();
    if (booking.startsAt <= now) throw new ConflictException({ code: "ALREADY_STARTED", message: "A lesson that has started cannot be cancelled." });

    // A learner who cancelled an unpaid hold and lost the race to their own payment never had the lesson confirmed to them: full refund.
    const wasPending = seen.pending;
    if (booking.status === "PENDING_PAYMENT") seen.pending = true;
    const refund = booking.status === "CONFIRMED" ? (wasPending ? "FULL" : refundOnCancel(by, booking.startsAt, now, this.settings.fullRefundHours)) : "NONE";
    // Order first, then booking: the same lock order as the payment webhook, so the two cannot deadlock. A payment
    // that lands first makes either update match nothing; then we look again (money that lands after finds the booking cancelled and is refunded).
    const orderId = booking.order?.status === "PENDING" ? booking.order.id : null;
    const changed = await this.prisma
      .$transaction(async (tx) => {
        if (orderId && (await tx.order.updateMany({ where: { id: orderId, status: "PENDING" }, data: { status: "CANCELLED" } })).count === 0) throw new BookingChanged();
        const updated = await tx.booking.updateMany({ where: { id: booking.id, status: booking.status }, data: { status: "CANCELLED", cancelledAt: now, cancelledById: user.id, cancelReason: reason?.trim() || null } });
        if (updated.count === 0) throw new BookingChanged();
        // The refund is recorded in this same transaction (reversed at once for a bank transfer, flagged otherwise).
        return refund === "FULL" && booking.order ? await this.payments.recordRefundInTransaction(tx, booking.order.id) : ("none" as const);
      })
      .catch((error: unknown) => {
        if (error instanceof BookingChanged) return null;
        throw error;
      });
    if (changed === null) return null;
    if (booking.order) await this.payments.finishRefund(booking.order.id, changed);
    // An unpaid hold the learner gave up: the payment link is cancelled too (best-effort, in the background).
    if (orderId && booking.order) this.payments.cancelCheckout(booking.order.provider, booking.order.providerReference);

    const other = by === "LEARNER" ? booking.tutorProfile.userId : booking.learnerId;
    if (booking.status === "CONFIRMED") {
      await this.notifications.notify({ userId: other, category: "REQUESTED", kind: "booking.cancelled", payload: { bookingId: booking.id, startsAt: booking.startsAt.toISOString(), by, refunded: refund === "FULL", manual: refund === "FULL" && !!booking.order && refundsByHand(booking.order.provider) } });
    }
    // A bank transfer is sent back by hand by an admin: say so, so nobody waits for an automatic refund.
    return { status: "CANCELLED", refund, refundManual: refund === "FULL" && !!booking.order && refundsByHand(booking.order.provider) };
  }

  private bookingView(tutorDefaultMeetingUrl: string | null, row: {
    id: string;
    status: string;
    startsAt: Date;
    endsAt: Date;
    note: string | null;
    cancelReason: string | null;
    meetingUrl: string | null;
    order: { status: string; amountVnd: number; tutorEarningVnd: number; testMode: boolean; expiresAt: Date; providerReference: string | null; releasedAt: Date | null; manualRefundDueAt?: Date | null; manualRefundDoneAt?: Date | null } | null;
    dispute?: { status: string; reason: string; resolution: string | null } | null;
    review?: { rating: number; comment: string | null } | null;
  }) {
    const now = new Date();
    return {
      id: row.id,
      status: row.status,
      startsAt: row.startsAt.toISOString(),
      endsAt: row.endsAt.toISOString(),
      note: row.note,
      cancelReason: row.cancelReason,
      // TUT-04: only the two sides of a confirmed lesson get here (both callers are scoped to them).
      meetingUrl: effectiveMeetingUrl(row.status, row.meetingUrl, tutorDefaultMeetingUrl),
      meetingUrlIsCustom: row.status === "CONFIRMED" && !!row.meetingUrl,
      order: row.order
        ? {
            status: row.order.status,
            amountVnd: row.order.amountVnd,
            tutorEarningVnd: row.order.tutorEarningVnd,
            testMode: row.order.testMode,
            expiresAt: row.order.expiresAt.toISOString(),
            releasedAt: row.order.releasedAt?.toISOString() ?? null,
            releaseDueAt: releaseAt(row.endsAt, this.settings.payoutHoldHours).toISOString(),
            // PAY-07: only the state of a by-hand refund (owed, or sent and when); never who sent it.
            refundPending: !!row.order.manualRefundDueAt && !row.order.manualRefundDoneAt,
            refundDoneAt: row.order.manualRefundDoneAt?.toISOString() ?? null,
          }
        : null,
      dispute: row.dispute ? { status: row.dispute.status, reason: row.dispute.reason, resolution: row.dispute.resolution } : null,
      review: row.review ? { rating: row.review.rating, comment: row.review.comment } : null,
      canReview: !row.review && (row.status === "COMPLETED" || (row.status === "CONFIRMED" && row.endsAt <= now)) && now.getTime() - row.endsAt.getTime() <= REVIEW_WINDOW_DAYS * 86_400_000,
      canDispute: !row.dispute && row.order?.status === "PAID" && !row.order.releasedAt && ["CONFIRMED", "COMPLETED"].includes(row.status) && canOpenDispute(row.startsAt, row.endsAt, now, this.settings.payoutHoldHours),
    };
  }

  async myBookings(user: AuthenticatedUser) {
    await this.payments.sweep();
    const rows = await this.prisma.booking.findMany({
      where: { learnerId: user.id },
      orderBy: { startsAt: "desc" },
      take: 100,
      include: { order: true, dispute: { select: { status: true, reason: true, resolution: true } }, review: { select: { rating: true, comment: true } }, tutorProfile: { select: { id: true, headline: true, defaultMeetingUrl: true, user: { select: authorSelect } } } },
    });
    return rows.map((row) => ({
      ...this.bookingView(row.tutorProfile.defaultMeetingUrl, row),
      tutor: { profileId: row.tutorProfile.id, headline: row.tutorProfile.headline, ...toAuthor(row.tutorProfile.user) },
      // The provider's order code: payOS names it in the address it sends the learner back to, so the page can match the lesson.
      paymentReference: row.status === "PENDING_PAYMENT" ? row.order?.providerReference ?? null : null,
      refundPolicyHours: this.settings.fullRefundHours,
    }));
  }

  async tutorBookings(user: AuthenticatedUser) {
    const profile = await this.ownProfile(user.id);
    await this.payments.sweep();
    const rows = await this.prisma.booking.findMany({
      where: { tutorProfileId: profile.id, status: { in: ["CONFIRMED", "COMPLETED", "CANCELLED"] } },
      orderBy: { startsAt: "desc" },
      take: 100,
      include: { order: true, dispute: { select: { status: true, reason: true, resolution: true } }, review: { select: { rating: true, comment: true } }, learner: { select: authorSelect } },
    });
    return rows.map((row) => ({ ...this.bookingView(profile.defaultMeetingUrl, row), learner: toAuthor(row.learner) }));
  }

  /**
   * TUT-04: the tutor sets (or clears, with null) the link of one confirmed lesson that has not ended. Anyone but
   * the lesson's tutor gets "not found": a lesson is nobody else's business. The learner is told when a link is set.
   */
  async setMeetingLink(user: AuthenticatedUser, bookingId: string, input: string | null) {
    const parsed = parseMeetingUrl(input);
    if (!parsed.ok) throw new UnprocessableEntityException({ code: "INVALID_MEETING_URL", message: parsed.message });
    const booking = await this.prisma.booking.findUnique({ where: { id: bookingId }, select: { id: true, status: true, startsAt: true, endsAt: true, learnerId: true, meetingUrl: true, tutorProfile: { select: { userId: true, defaultMeetingUrl: true } } } });
    if (!booking || booking.tutorProfile.userId !== user.id) throw new NotFoundException({ code: "BOOKING_NOT_FOUND", message: "Booking not found." });
    if (booking.status !== "CONFIRMED") throw new ConflictException({ code: "NOT_CONFIRMED", message: "Only a confirmed lesson can have a meeting link." });
    if (booking.endsAt <= new Date()) throw new ConflictException({ code: "LESSON_ENDED", message: "This lesson has already ended." });
    // The "not ended" check is in the write itself, so a lesson that ends between the read and the write is refused too.
    const updated = await this.prisma.booking.updateMany({ where: { id: booking.id, status: "CONFIRMED", endsAt: { gt: new Date() } }, data: { meetingUrl: parsed.url } });
    if (updated.count === 0) throw new ConflictException({ code: "BOOKING_CHANGED", message: "This booking just changed (or the lesson has ended). Please try again." });
    // Tell the learner only when the link they would open has changed: the same link again says nothing new, and
    // clearing a lesson's own link changes it back to the default room (if there is one).
    const before = booking.meetingUrl ?? booking.tutorProfile.defaultMeetingUrl;
    const after = parsed.url ?? booking.tutorProfile.defaultMeetingUrl;
    if (before !== after) {
      await this.notifications.notify({ userId: booking.learnerId, category: "REQUESTED", kind: "booking.meeting_link", groupKey: `booking.meeting_link:${booking.id}`, payload: { bookingId: booking.id, startsAt: booking.startsAt.toISOString() } });
    }
    return { meetingUrl: parsed.url ?? booking.tutorProfile.defaultMeetingUrl, meetingUrlIsCustom: !!parsed.url };
  }

  /** The tutor's money: earned so far, by real and test, from the ledger itself. */
  async earnings(user: AuthenticatedUser) {
    const profile = await this.ownProfile(user.id);
    await this.payments.sweep();
    // From the ledger itself: released (the hold is over) and held (lesson not yet over + the hold, or under dispute).
    const [released, held, upcoming] = await Promise.all([
      this.prisma.ledgerEntry.groupBy({ by: ["testMode"], where: { tutorProfileId: profile.id, account: "TUTOR", order: { releasedAt: { not: null } } }, _sum: { amountVnd: true } }),
      this.prisma.ledgerEntry.groupBy({ by: ["testMode"], where: { tutorProfileId: profile.id, account: "TUTOR", order: { releasedAt: null, status: "PAID" } }, _sum: { amountVnd: true } }),
      this.prisma.booking.count({ where: { tutorProfileId: profile.id, status: "CONFIRMED" } }),
    ]);
    const pick = (rows: typeof released, testMode: boolean) => rows.find((row) => row.testMode === testMode)?._sum.amountVnd ?? 0;
    return {
      availableVnd: pick(released, false),
      heldVnd: pick(held, false),
      testAvailableVnd: pick(released, true),
      testHeldVnd: pick(held, true),
      upcomingLessons: upcoming,
      commissionBps: this.settings.commissionBps,
      payoutHoldHours: this.settings.payoutHoldHours,
    };
  }
}
