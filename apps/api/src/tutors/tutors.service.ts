import { ConflictException, ForbiddenException, Inject, Injectable, NotFoundException, ServiceUnavailableException, UnprocessableEntityException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { AuthenticatedUser } from "../auth/current-user";
import { AuditLogService } from "../common/audit/audit-log.service";
import { toAuthor } from "../community/community.service";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { STORAGE_SERVICE, storageNotConfigured, type StorageService } from "../storage/storage.service";
import { parseMeetingUrl } from "../bookings/meeting-link.rules";
import { assertNoContactInfo } from "./contact-guard";
import { IDENTITY_PROVIDER, IdentityUnavailableError, type IdentityProvider } from "./identity/identity-provider";
import {
  DOCUMENT_URL_TTL_SECONDS,
  EDITABLE,
  MAX_DOCUMENT_BYTES,
  MAX_DOCUMENTS,
  detectDocumentType,
  missingForReview,
  nextStatus,
  safeFileName,
  type ReviewDecision,
  type TutorStatus,
  type UpdateTutorProfile,
} from "./tutors.rules";

const authorSelect = { id: true, displayName: true, avatarKey: true, avatarUpdatedAt: true, createdAt: true, suspendedAt: true } as const;
const documentSelect = { id: true, kind: true, mimeType: true, fileSize: true, fileName: true, createdAt: true } as const;

type ProfileRow = Awaited<ReturnType<TutorsService["loadMine"]>>;

/**
 * TUT-01 — tutor applications, their review and the public directory.
 * Every write is scoped to the resolved user; only an admin moves a profile
 * to APPROVED, and every admin decision and every admin read of a document
 * is written to the audit log.
 */
@Injectable()
export class TutorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
    private readonly notifications: NotificationsService,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    @Inject(IDENTITY_PROVIDER) private readonly identity: IdentityProvider,
  ) {}

  // ---- the applicant ------------------------------------------------------------

  loadMine(userId: string) {
    return this.prisma.tutorProfile.findUnique({ where: { userId }, include: { documents: { select: documentSelect, orderBy: { createdAt: "asc" } } } });
  }

  async getMine(userId: string) {
    const [profile, hasPhoto] = await Promise.all([this.loadMine(userId), this.hasPhoto(userId)]);
    return this.mineView(profile, hasPhoto);
  }

  private async hasPhoto(userId: string): Promise<boolean> {
    return Boolean((await this.prisma.user.findUnique({ where: { id: userId }, select: { avatarKey: true } }))?.avatarKey);
  }

  private mineView(profile: ProfileRow, hasPhoto: boolean) {
    const identity = { provider: this.identity.name, available: this.identity.name !== "none", testMode: this.identity.isTestMode };
    if (!profile) return { profile: null, missing: missingForReview({ hasPhoto, headline: "", bio: "", specialties: [], ieltsOverall: null, identityStatus: "NOT_STARTED", documentKinds: [] }), identity, hasPhoto };
    return {
      profile: {
        id: profile.id,
        status: profile.status,
        headline: profile.headline,
        bio: profile.bio,
        specialties: profile.specialties,
        ieltsOverall: profile.ieltsOverall,
        teachingYears: profile.teachingYears,
        languages: profile.languages,
        hourlyRateVnd: profile.hourlyRateVnd,
        defaultMeetingUrl: profile.defaultMeetingUrl,
        identityStatus: profile.identityStatus,
        identityTestData: profile.identityTestData,
        identityCheckedAt: profile.identityCheckedAt?.toISOString() ?? null,
        submittedAt: profile.submittedAt?.toISOString() ?? null,
        reviewedAt: profile.reviewedAt?.toISOString() ?? null,
        reviewNote: profile.reviewNote,
        documents: profile.documents.map((document) => ({ ...document, createdAt: document.createdAt.toISOString() })),
      },
      missing: missingForReview({
        hasPhoto,
        headline: profile.headline,
        bio: profile.bio,
        specialties: profile.specialties,
        ieltsOverall: profile.ieltsOverall,
        identityStatus: profile.identityStatus,
        documentKinds: profile.documents.map((document) => document.kind),
      }),
      identity,
      hasPhoto,
    };
  }

  private async ensureMine(userId: string) {
    return (await this.loadMine(userId)) ?? (await this.prisma.tutorProfile.create({ data: { userId }, include: { documents: { select: documentSelect } } }));
  }

  async updateMine(user: AuthenticatedUser, input: UpdateTutorProfile) {
    const profile = await this.ensureMine(user.id);
    // Under review everything is locked except the lesson room, which is not part of what the reviewer checks (TUT-04).
    if (profile.status === "SUBMITTED" && Object.entries(input).some(([field, value]) => value !== undefined && field !== "defaultMeetingUrl")) {
      throw new ConflictException({ code: "UNDER_REVIEW", message: "The profile is being reviewed; it can be edited again after the decision." });
    }
    // A listed tutor keeps the details shown to learners up to date; the band was checked against a document, so it cannot change without a new review.
    if ((profile.status === "APPROVED" || profile.status === "SUSPENDED") && input.ieltsOverall !== undefined && input.ieltsOverall !== profile.ieltsOverall) {
      throw new UnprocessableEntityException({ code: "REVIEW_REQUIRED", message: "A changed IELTS band needs a new review." });
    }
    assertNoContactInfo({ headline: input.headline, bio: input.bio });
    // TUT-04: the lesson room is not free text: only a known video-call link, so the contact guard does not apply to it.
    const data: typeof input = { ...input };
    if (input.defaultMeetingUrl !== undefined) {
      const parsed = parseMeetingUrl(input.defaultMeetingUrl);
      if (!parsed.ok) throw new UnprocessableEntityException({ code: "INVALID_MEETING_URL", message: parsed.message });
      data.defaultMeetingUrl = parsed.url;
    }
    await this.prisma.tutorProfile.update({ where: { id: profile.id }, data });
    if (input.defaultMeetingUrl !== undefined && data.defaultMeetingUrl !== profile.defaultMeetingUrl) await this.tellLearnersOfNewRoom(profile.id);
    return this.getMine(user.id);
  }

  /**
   * TUT-04: the default room changed (or was cleared): tell the learners of upcoming confirmed lessons that use it,
   * i.e. those without a link of their own. Bounded (the next 100 lessons) and best-effort: a failed notification
   * must not undo the save.
   */
  private async tellLearnersOfNewRoom(profileId: string) {
    try {
      const lessons = await this.prisma.booking.findMany({
        where: { tutorProfileId: profileId, status: "CONFIRMED", meetingUrl: null, endsAt: { gt: new Date() } },
        orderBy: { startsAt: "asc" },
        take: 100,
        select: { id: true, learnerId: true, startsAt: true },
      });
      for (const lesson of lessons) {
        await this.notifications.notify({ userId: lesson.learnerId, category: "REQUESTED", kind: "booking.meeting_link", groupKey: `booking.meeting_link:${lesson.id}`, payload: { bookingId: lesson.id, startsAt: lesson.startsAt.toISOString() } });
      }
    } catch {
      /* best-effort */
    }
  }

  async uploadDocument(user: AuthenticatedUser, kind: "IELTS_RESULT" | "TEACHING_CERTIFICATE" | "DEGREE", file: { buffer: Buffer; originalname?: string; size: number } | undefined) {
    if (!file?.buffer?.length) throw new UnprocessableEntityException({ code: "FILE_REQUIRED", message: "Attach a PDF, PNG or JPEG file." });
    if (file.size > MAX_DOCUMENT_BYTES) throw new UnprocessableEntityException({ code: "FILE_TOO_LARGE", message: "Files can be up to 5 MB." });
    const type = detectDocumentType(file.buffer);
    if (!type) throw new UnprocessableEntityException({ code: "UNSUPPORTED_FILE", message: "Only PDF, PNG or JPEG files are accepted." });
    if (!this.storage.isConfigured) throw storageNotConfigured();

    const profile = await this.ensureMine(user.id);
    if (!EDITABLE.includes(profile.status as TutorStatus)) throw new ConflictException({ code: "NOT_EDITABLE", message: "Documents can be changed while the application is a draft or needs changes." });
    if (profile.documents.length >= MAX_DOCUMENTS) throw new UnprocessableEntityException({ code: "TOO_MANY_FILES", message: `Up to ${MAX_DOCUMENTS} documents.` });

    const storageKey = `tutor-documents/${user.id}/${randomUUID()}.${type.extension}`;
    await this.storage.put(storageKey, file.buffer, type.mime);
    await this.prisma.tutorDocument.create({ data: { profileId: profile.id, kind, storageKey, mimeType: type.mime, fileSize: file.size, fileName: safeFileName(file.originalname) } });
    return this.getMine(user.id);
  }

  async deleteDocument(user: AuthenticatedUser, documentId: string) {
    const document = await this.prisma.tutorDocument.findUnique({ where: { id: documentId }, include: { profile: { select: { userId: true, status: true } } } });
    if (!document || document.profile.userId !== user.id) throw new NotFoundException({ code: "DOCUMENT_NOT_FOUND", message: "Document not found." });
    if (!EDITABLE.includes(document.profile.status as TutorStatus)) throw new ConflictException({ code: "NOT_EDITABLE", message: "Documents can be changed while the application is a draft or needs changes." });
    await this.prisma.tutorDocument.delete({ where: { id: documentId } });
    await this.storage.delete(document.storageKey).catch(() => undefined);
    return this.getMine(user.id);
  }

  /** The owner opens their own file (no audit: it is theirs). */
  async ownDocumentUrl(user: AuthenticatedUser, documentId: string) {
    const document = await this.prisma.tutorDocument.findUnique({ where: { id: documentId }, include: { profile: { select: { userId: true } } } });
    if (!document || document.profile.userId !== user.id) throw new NotFoundException({ code: "DOCUMENT_NOT_FOUND", message: "Document not found." });
    return { url: await this.storage.getSignedReadUrl(document.storageKey, DOCUMENT_URL_TTL_SECONDS), expiresInSeconds: DOCUMENT_URL_TTL_SECONDS };
  }

  async startIdentity(user: AuthenticatedUser, returnUrl: string) {
    const profile = await this.ensureMine(user.id);
    if (!EDITABLE.includes(profile.status as TutorStatus)) throw new ConflictException({ code: "NOT_EDITABLE", message: "Identity is verified while the application is a draft." });
    if (profile.identityStatus === "VERIFIED") throw new ConflictException({ code: "ALREADY_VERIFIED", message: "Identity is already verified." });
    let session: { reference: string; redirectUrl: string };
    try {
      session = await this.identity.startSession({ userId: user.id, returnUrl });
    } catch (error) {
      if (error instanceof IdentityUnavailableError) {
        throw new ServiceUnavailableException({ code: "IDENTITY_UNAVAILABLE", message: "Identity verification is not available yet." });
      }
      throw error;
    }
    await this.prisma.tutorProfile.update({
      where: { id: profile.id },
      data: { identityStatus: "PENDING", identityProvider: this.identity.name, identityReference: session.reference, identityTestData: this.identity.isTestMode, identityCheckedAt: null },
    });
    return { redirectUrl: session.redirectUrl, testMode: this.identity.isTestMode };
  }

  /**
   * The development mock's "result", chosen on a page labelled as a
   * simulation. Refused unless the configured provider is the mock — which
   * never runs in production — so this cannot verify anyone for real.
   */
  async completeTestIdentity(user: AuthenticatedUser, reference: string, outcome: "VERIFIED" | "FAILED") {
    if (!this.identity.isTestMode) throw new ForbiddenException({ code: "NOT_TEST_MODE", message: "Only available with the development identity provider." });
    const profile = await this.prisma.tutorProfile.findUnique({ where: { identityReference: reference }, select: { id: true, userId: true, identityStatus: true } });
    if (!profile || profile.userId !== user.id) throw new NotFoundException({ code: "SESSION_NOT_FOUND", message: "No such verification session." });
    if (profile.identityStatus !== "PENDING") throw new ConflictException({ code: "SESSION_CLOSED", message: "This verification session is already closed." });
    await this.prisma.tutorProfile.update({ where: { id: profile.id }, data: { identityStatus: outcome, identityCheckedAt: new Date(), identityTestData: true } });
    return this.getMine(user.id);
  }

  async submit(user: AuthenticatedUser) {
    const profile = await this.loadMine(user.id);
    if (!profile) throw new NotFoundException({ code: "NO_PROFILE", message: "Start an application first." });
    if (!EDITABLE.includes(profile.status as TutorStatus)) throw new ConflictException({ code: "NOT_EDITABLE", message: "This application is not open for submission." });
    const missing = this.mineView(profile, await this.hasPhoto(user.id)).missing;
    if (missing.length) throw new UnprocessableEntityException({ code: "INCOMPLETE", message: "The application is incomplete.", details: { missing } });
    await this.prisma.tutorProfile.update({ where: { id: profile.id }, data: { status: "SUBMITTED", submittedAt: new Date() } });
    return this.getMine(user.id);
  }

  // ---- the public directory ------------------------------------------------------

  private publicCard(
    profile: {
      id: string;
      headline: string;
      specialties: string[];
      ieltsOverall: number | null;
      teachingYears: number;
      languages: string[];
      hourlyRateVnd: number | null;
      identityStatus: string;
      identityTestData: boolean;
      reviewedAt: Date | null;
      user: { id: string; displayName: string | null; avatarKey: string | null; avatarUpdatedAt: Date | null; createdAt: Date };
    },
    rating: { average: number; count: number } | null = null,
  ) {
    return {
      id: profile.id,
      // TUT-03: from reviews of completed lessons only; null until the first one.
      rating,
      tutor: toAuthor(profile.user),
      headline: profile.headline,
      specialties: profile.specialties,
      ieltsOverall: profile.ieltsOverall,
      teachingYears: profile.teachingYears,
      languages: profile.languages,
      hourlyRateVnd: profile.hourlyRateVnd,
      // What the badges may claim: the check passed, and whether it was a test.
      identityVerified: profile.identityStatus === "VERIFIED",
      identityTestData: profile.identityTestData,
      approvedAt: profile.reviewedAt?.toISOString() ?? null,
    };
  }

  async listPublic(query: { skill?: string; page: number }) {
    // Listed only with a photo: a tutor who removes theirs leaves the directory until they add one.
    // ADM-01: and never while the tutor's account is suspended or banned.
    const where = { status: "APPROVED" as const, user: { avatarKey: { not: null }, suspendedAt: null }, ...(query.skill ? { specialties: { has: query.skill } } : {}) };
    const pageSize = 24;
    const [rows, total] = await Promise.all([
      this.prisma.tutorProfile.findMany({
        where,
        orderBy: [{ ieltsOverall: "desc" }, { reviewedAt: "desc" }, { id: "asc" }],
        skip: (query.page - 1) * pageSize,
        take: pageSize,
        include: { user: { select: authorSelect } },
      }),
      this.prisma.tutorProfile.count({ where }),
    ]);
    const ratings = await this.ratings(rows.map((row) => row.id));
    return { page: query.page, pageSize, total, items: rows.map((row) => this.publicCard(row, ratings.get(row.id) ?? null)) };
  }

  async getPublic(id: string) {
    const profile = await this.prisma.tutorProfile.findUnique({ where: { id }, include: { user: { select: authorSelect } } });
    if (!profile || profile.status !== "APPROVED" || !profile.user.avatarKey || profile.user.suspendedAt) throw new NotFoundException({ code: "TUTOR_NOT_FOUND", message: "Tutor not found." });
    const ratings = await this.ratings([profile.id]);
    return { ...this.publicCard(profile, ratings.get(profile.id) ?? null), bio: profile.bio };
  }

  /** TUT-03: average rating and count per tutor. */
  private async ratings(profileIds: string[]): Promise<Map<string, { average: number; count: number }>> {
    if (!profileIds.length) return new Map();
    const rows = await this.prisma.tutorReview.groupBy({ by: ["tutorProfileId"], where: { tutorProfileId: { in: profileIds } }, _avg: { rating: true }, _count: { _all: true } });
    return new Map(rows.map((row) => [row.tutorProfileId, { average: Math.round((row._avg.rating ?? 0) * 10) / 10, count: row._count._all }]));
  }

  // ---- admin review ---------------------------------------------------------------

  async queue(status: TutorStatus) {
    const rows = await this.prisma.tutorProfile.findMany({
      where: { status },
      orderBy: [{ submittedAt: "asc" }, { updatedAt: "asc" }],
      take: 100,
      include: { user: { select: { ...authorSelect, email: true } }, documents: { select: documentSelect } },
    });
    return rows.map((row) => ({
      ...this.publicCard(row),
      status: row.status,
      bio: row.bio,
      email: row.user.email,
      identityProvider: row.identityProvider,
      identityCheckedAt: row.identityCheckedAt?.toISOString() ?? null,
      submittedAt: row.submittedAt?.toISOString() ?? null,
      reviewNote: row.reviewNote,
      documents: row.documents.map((document) => ({ ...document, createdAt: document.createdAt.toISOString() })),
    }));
  }

  /** An admin opens a certificate: a two-minute link, and an audit entry saying who and when. */
  async adminDocumentUrl(admin: AuthenticatedUser, documentId: string) {
    const document = await this.prisma.tutorDocument.findUnique({ where: { id: documentId }, select: { storageKey: true, profileId: true, kind: true } });
    if (!document) throw new NotFoundException({ code: "DOCUMENT_NOT_FOUND", message: "Document not found." });
    await this.audit.record({ actorId: admin.id, action: "tutor.document.view", targetType: "TUTOR_PROFILE", targetId: document.profileId, metadata: { documentId, kind: document.kind } });
    return { url: await this.storage.getSignedReadUrl(document.storageKey, DOCUMENT_URL_TTL_SECONDS), expiresInSeconds: DOCUMENT_URL_TTL_SECONDS };
  }

  async review(admin: AuthenticatedUser, profileId: string, decision: ReviewDecision, note: string, checks?: { photoClearFace: true; ieltsResultMatches: true; videoInterviewed: true }) {
    const profile = await this.prisma.tutorProfile.findUnique({ where: { id: profileId }, select: { id: true, userId: true, status: true, identityStatus: true, user: { select: { avatarKey: true } } } });
    if (!profile) throw new NotFoundException({ code: "TUTOR_NOT_FOUND", message: "Tutor not found." });
    if (profile.userId === admin.id) throw new ForbiddenException({ code: "OWN_PROFILE", message: "Nobody reviews their own application." });
    const to = nextStatus(profile.status as TutorStatus, decision);
    if (!to) throw new ConflictException({ code: "INVALID_TRANSITION", message: `Cannot ${decision.toLowerCase()} a profile that is ${profile.status.toLowerCase()}.` });
    if (decision === "APPROVE" && !profile.user.avatarKey) throw new UnprocessableEntityException({ code: "NO_PHOTO", message: "The applicant has no profile photo." });
    // The reviewer vetted the person: the photo shows their face, the IELTS result
    // matches the band, and they met on a video call (face matching the photo, a short teaching sample).
    if (decision === "APPROVE" && !checks) throw new UnprocessableEntityException({ code: "CHECKS_REQUIRED", message: "Confirm the photo, the IELTS result and the video interview before approving." });

    await this.prisma.tutorProfile.update({ where: { id: profileId }, data: { status: to, reviewedAt: new Date(), reviewedById: admin.id, reviewNote: note } });
    await this.audit.record({ actorId: admin.id, action: `tutor.${decision.toLowerCase()}`, targetType: "TUTOR_PROFILE", targetId: profileId, reason: note, metadata: { from: profile.status, to, ...(checks ? { checks } : {}) } });
    await this.notifications.notify({ userId: profile.userId, category: "REQUESTED", kind: "tutor.reviewed", payload: { decision, note } });
    return { status: to };
  }
}
