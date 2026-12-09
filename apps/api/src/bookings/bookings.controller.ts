import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { z } from "zod";
import { AuthenticatedUserGuard, CurrentUser, type AuthenticatedUser } from "../auth/current-user";
import type { Env } from "../config/env.schema";
import { ZodBodyPipe } from "../common/validation/zod-body.pipe";
import { Roles } from "../auth/roles.decorator";
import { DAYS_OFF_MAX_PER_REQUEST, isDateKey } from "./days-off.rules";
import { BookingsService } from "./bookings.service";
import { DisputesService } from "./disputes.service";
import { ReviewsService } from "./reviews.service";

const WeeklySlotSchema = z
  .object({
    weekday: z.number().int().min(0).max(6),
    // Quarter hours, so slots line up.
    startMinute: z.number().int().min(0).max(1425).multipleOf(15),
    durationMinutes: z.union([z.literal(30), z.literal(45), z.literal(60), z.literal(90), z.literal(120)]),
  })
  .strict();
const AvailabilitySchema = z.object({ slots: z.array(WeeklySlotSchema).max(40) }).strict();
const DateKeySchema = z.string().refine(isDateKey, "Use a real date written as YYYY-MM-DD");
const DaysOffSchema = z
  .object({
    dates: z.array(DateKeySchema).min(1).max(DAYS_OFF_MAX_PER_REQUEST),
    reason: z.string().trim().max(120).optional(),
  })
  .strict()
  .refine((value) => new Set(value.dates).size === value.dates.length, { message: "Each date may appear once", path: ["dates"] });
const BookSchema = z.object({ startsAt: z.iso.datetime(), note: z.string().trim().max(500).optional() }).strict();
const CancelSchema = z.object({ reason: z.string().trim().max(500).optional() }).strict();
const MeetingLinkSchema = z.object({ url: z.string().max(1000).nullable() }).strict();
const DisputeSchema = z.object({ reason: z.enum(["TUTOR_NO_SHOW", "LESSON_CUT_SHORT", "NOT_AS_DESCRIBED", "OTHER"]), details: z.string().trim().max(1000).optional() }).strict();
const DisputeQuerySchema = z.object({ status: z.enum(["OPEN", "REFUNDED", "REJECTED"]).default("OPEN") }).strict();
const ResolveSchema = z.object({ decision: z.enum(["REFUND", "REJECT"]), note: z.string().trim().min(3).max(1000) }).strict();
const ReviewSchema = z.object({ rating: z.number().int().min(1).max(5), comment: z.string().trim().max(1000).optional() }).strict();

/**
 * TUT-02 — availability, slots, booking and cancelling. The price, the
 * commission and every status come from the server; a client only picks a
 * time and, if it wants, writes a note.
 */
@Controller()
export class BookingsController {
  constructor(
    private readonly bookings: BookingsService,
    private readonly disputes: DisputesService,
    private readonly reviews: ReviewsService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** TUT-03: the learner of a lesson that took place reviews the tutor, once. */
  @Post("bookings/:id/review")
  @HttpCode(201)
  @UseGuards(AuthenticatedUserGuard)
  review(@CurrentUser() user: AuthenticatedUser, @Param("id", new ParseUUIDPipe()) id: string, @Body(new ZodBodyPipe(ReviewSchema)) body: z.infer<typeof ReviewSchema>) {
    return this.reviews.create(user, id, body.rating, body.comment);
  }

  /** TUT-03, public: an approved tutor’s rating and latest reviews. */
  @Get("tutors/:id/reviews")
  tutorReviews(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.reviews.list(id);
  }

  /** PAY-02: the learner reports a problem with a paid lesson, from its start until the hold ends. */
  @Post("bookings/:id/dispute")
  @HttpCode(201)
  @UseGuards(AuthenticatedUserGuard)
  dispute(@CurrentUser() user: AuthenticatedUser, @Param("id", new ParseUUIDPipe()) id: string, @Body(new ZodBodyPipe(DisputeSchema)) body: z.infer<typeof DisputeSchema>) {
    return this.disputes.open(user, id, body.reason, body.details);
  }

  @Get("tutors/me/availability")
  @UseGuards(AuthenticatedUserGuard)
  availability(@CurrentUser() user: AuthenticatedUser) {
    return this.bookings.getAvailability(user);
  }

  @Put("tutors/me/availability")
  @UseGuards(AuthenticatedUserGuard)
  setAvailability(@CurrentUser() user: AuthenticatedUser, @Body(new ZodBodyPipe(AvailabilitySchema)) body: z.infer<typeof AvailabilitySchema>) {
    return this.bookings.setAvailability(user, body.slots);
  }

  /** TUT-05: the tutor's upcoming days off. */
  @Get("tutors/me/days-off")
  @UseGuards(AuthenticatedUserGuard)
  daysOff(@CurrentUser() user: AuthenticatedUser) {
    return this.bookings.listDaysOff(user);
  }

  @Post("tutors/me/days-off")
  @HttpCode(201)
  @UseGuards(AuthenticatedUserGuard)
  addDaysOff(@CurrentUser() user: AuthenticatedUser, @Body(new ZodBodyPipe(DaysOffSchema)) body: z.infer<typeof DaysOffSchema>) {
    return this.bookings.addDaysOff(user, body.dates, body.reason);
  }

  @Delete("tutors/me/days-off/:date")
  @UseGuards(AuthenticatedUserGuard)
  removeDayOff(@CurrentUser() user: AuthenticatedUser, @Param("date") date: string) {
    if (!isDateKey(date)) throw new BadRequestException({ code: "VALIDATION_FAILED", message: "Use a date written as YYYY-MM-DD." });
    return this.bookings.removeDayOff(user, date);
  }

  @Get("tutors/me/bookings")
  @UseGuards(AuthenticatedUserGuard)
  tutorBookings(@CurrentUser() user: AuthenticatedUser) {
    return this.bookings.tutorBookings(user);
  }

  @Get("tutors/me/earnings")
  @UseGuards(AuthenticatedUserGuard)
  earnings(@CurrentUser() user: AuthenticatedUser) {
    return this.bookings.earnings(user);
  }

  /** Public: the open slots of an approved tutor. */
  @Get("tutors/:id/slots")
  slots(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.bookings.slots(id);
  }

  @Post("tutors/:id/bookings")
  @HttpCode(201)
  @UseGuards(AuthenticatedUserGuard)
  book(@CurrentUser() user: AuthenticatedUser, @Param("id", new ParseUUIDPipe()) id: string, @Body(new ZodBodyPipe(BookSchema)) body: z.infer<typeof BookSchema>) {
    return this.bookings.book(user, id, body.startsAt, body.note, `${this.config.get("WEB_APP_ORIGIN", { infer: true }).replace(/\/+$/, "")}/bookings`);
  }

  @Get("bookings/mine")
  @UseGuards(AuthenticatedUserGuard)
  mine(@CurrentUser() user: AuthenticatedUser) {
    return this.bookings.myBookings(user);
  }

  /** TUT-04: the tutor of a confirmed lesson sets or clears (null) its meeting link. */
  @Put("bookings/:id/meeting-link")
  @UseGuards(AuthenticatedUserGuard)
  setMeetingLink(@CurrentUser() user: AuthenticatedUser, @Param("id", new ParseUUIDPipe()) id: string, @Body(new ZodBodyPipe(MeetingLinkSchema)) body: z.infer<typeof MeetingLinkSchema>) {
    return this.bookings.setMeetingLink(user, id, body.url);
  }

  @Post("bookings/:id/cancel")
  @HttpCode(200)
  @UseGuards(AuthenticatedUserGuard)
  cancel(@CurrentUser() user: AuthenticatedUser, @Param("id", new ParseUUIDPipe()) id: string, @Body(new ZodBodyPipe(CancelSchema)) body: z.infer<typeof CancelSchema>) {
    return this.bookings.cancel(user, id, body.reason);
  }
}

/** /api/v1/admin/disputes — reported lessons. Admins only. */
@Controller("admin/disputes")
@UseGuards(AuthenticatedUserGuard)
@Roles("ADMIN")
export class AdminDisputesController {
  constructor(private readonly disputes: DisputesService) {}

  @Get()
  queue(@Query(new ZodBodyPipe(DisputeQuerySchema)) query: z.infer<typeof DisputeQuerySchema>) {
    return this.disputes.queue(query.status);
  }

  @Post(":id/resolve")
  @HttpCode(200)
  resolve(@CurrentUser() user: AuthenticatedUser, @Param("id", new ParseUUIDPipe()) id: string, @Body(new ZodBodyPipe(ResolveSchema)) body: z.infer<typeof ResolveSchema>) {
    return this.disputes.resolve(user, id, body.decision, body.note);
  }
}
