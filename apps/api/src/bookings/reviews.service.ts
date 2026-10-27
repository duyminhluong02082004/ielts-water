import { ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/current-user";
import { toAuthor } from "../community/community.service";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { assertNoContactInfo } from "../tutors/contact-guard";

const authorSelect = { id: true, displayName: true, avatarKey: true, avatarUpdatedAt: true, createdAt: true } as const;
/** A review can be written until this long after the lesson. */
export const REVIEW_WINDOW_DAYS = 30;

/**
 * TUT-03 — reviews come only from lessons that took place: one per
 * completed booking, by its learner, within 30 days. Nobody else can write
 * one, so a rating cannot be bought with fake accounts.
 */
@Injectable()
export class ReviewsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async create(user: AuthenticatedUser, bookingId: string, rating: number, comment: string | undefined) {
    const booking = await this.prisma.booking.findUnique({ where: { id: bookingId }, include: { review: { select: { id: true } }, tutorProfile: { select: { id: true, userId: true } } } });
    if (!booking || booking.learnerId !== user.id) throw new NotFoundException({ code: "BOOKING_NOT_FOUND", message: "Booking not found." });
    // CONFIRMED and over is a lesson the sweep has not marked yet.
    const tookPlace = booking.status === "COMPLETED" || (booking.status === "CONFIRMED" && booking.endsAt.getTime() <= Date.now());
    if (!tookPlace) throw new UnprocessableEntityException({ code: "NOT_COMPLETED", message: "Only a lesson that took place can be reviewed." });
    if (Date.now() - booking.endsAt.getTime() > REVIEW_WINDOW_DAYS * 86_400_000) throw new UnprocessableEntityException({ code: "TOO_LATE", message: `Reviews are open for ${REVIEW_WINDOW_DAYS} days after the lesson.` });
    if (booking.review) throw new ConflictException({ code: "ALREADY_REVIEWED", message: "This lesson already has a review." });
    assertNoContactInfo({ comment });

    const review = await this.prisma.tutorReview.create({
      data: { bookingId, tutorProfileId: booking.tutorProfile.id, learnerId: user.id, rating, comment: comment?.trim() || null },
      select: { id: true, rating: true, comment: true, createdAt: true },
    });
    await this.notifications.notify({ userId: booking.tutorProfile.userId, category: "PRODUCT", kind: "tutor.reviewed_by_learner", payload: { rating, profileId: booking.tutorProfile.id } });
    return { ...review, createdAt: review.createdAt.toISOString() };
  }

  /** Public: an approved tutor's average, count and latest reviews. */
  async list(profileId: string) {
    const profile = await this.prisma.tutorProfile.findUnique({ where: { id: profileId }, select: { status: true } });
    if (!profile || profile.status !== "APPROVED") throw new NotFoundException({ code: "TUTOR_NOT_FOUND", message: "Tutor not found." });
    const [stats, rows] = await Promise.all([
      this.prisma.tutorReview.aggregate({ where: { tutorProfileId: profileId }, _avg: { rating: true }, _count: { _all: true } }),
      this.prisma.tutorReview.findMany({ where: { tutorProfileId: profileId }, orderBy: { createdAt: "desc" }, take: 20, include: { booking: { select: { learner: { select: authorSelect } } } } }),
    ]);
    return {
      average: stats._avg.rating === null ? null : Math.round(stats._avg.rating * 10) / 10,
      count: stats._count._all,
      items: rows.map((row) => ({ id: row.id, rating: row.rating, comment: row.comment, createdAt: row.createdAt.toISOString(), learner: toAuthor(row.booking.learner) })),
    };
  }
}
