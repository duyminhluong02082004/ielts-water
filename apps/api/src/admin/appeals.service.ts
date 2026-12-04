import { ConflictException, HttpException, HttpStatus, Inject, Injectable, NotFoundException, UnprocessableEntityException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { detectAvatarType } from "../auth/avatar";
import { AuthService, accountBanned } from "../auth/auth.service";
import type { AuthenticatedUser } from "../auth/current-user";
import { AuditLogService } from "../common/audit/audit-log.service";
import { PrismaService } from "../prisma/prisma.service";
import { STORAGE_SERVICE, storageNotConfigured, type StorageService } from "../storage/storage.service";
import type { AppealCredentials, DecideAppeal, ListAppealsQuery, SubmitAppeal } from "./admin.schema";
import { adminContactEmail } from "./contact-email";
import { APPEALS_PER_DAY, DAY_MS, EVIDENCE_MAX_IMAGES, EVIDENCE_MAX_IMAGE_BYTES, EVIDENCE_URL_TTL_SECONDS } from "./moderation.constants";
import { ModerationNoticeService } from "./moderation-notices.service";
import { banDeadline, clockStopped } from "./suspension.rules";
import { UserSuspensionService } from "./user-suspension.service";

const PAGE_SIZE = 20;

export type UploadedImage = { buffer: Buffer; size: number };

/**
 * ADM-01 — suspension appeals. The public half (a suspended person, no
 * session) proves the account with email + password and submits text and up to
 * three images; the admin half lists and decides them.
 */
@Injectable()
export class AppealsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
    private readonly audit: AuditLogService,
    private readonly suspension: UserSuspensionService,
    private readonly notices: ModerationNoticeService,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
  ) {}

  /** What a suspended person may see after proving the account: why, until when, and whether an appeal is open. No session is created. */
  async status(credentials: AppealCredentials) {
    const user = await this.auth.verifySuspendedAccount(credentials.email, credentials.password);
    const appeals = await this.prisma.suspensionAppeal.findMany({ where: { userId: user.id, createdAt: { gte: user.suspendedAt } }, orderBy: { createdAt: "desc" }, take: 5, select: { status: true, createdAt: true, decisionReason: true, decidedAt: true } });
    const stopped = clockStopped({ suspendedAt: user.suspendedAt, contactedAt: user.suspensionContactedAt, appealTimes: appeals.map((appeal) => appeal.createdAt) });
    const open = appeals.find((appeal) => appeal.status === "PENDING");
    const decided = appeals.find((appeal) => appeal.status !== "PENDING");
    return {
      suspendedAt: user.suspendedAt.toISOString(),
      reason: user.suspendedReason,
      banned: user.bannedAt !== null,
      deadline: user.bannedAt || stopped ? null : banDeadline(user.suspendedAt).toISOString(),
      canAppeal: user.bannedAt === null,
      openAppeal: open ? { createdAt: open.createdAt.toISOString() } : null,
      lastDecision: decided ? { status: decided.status, reason: decided.decisionReason } : null,
      contactEmail: adminContactEmail(),
    };
  }

  async submit(input: SubmitAppeal, files: UploadedImage[]): Promise<{ id: string }> {
    const user = await this.auth.verifySuspendedAccount(input.email, input.password);
    if (user.bannedAt) throw accountBanned();
    // Past the deadline but the sweep has not run yet: the ban applies now, not at the next sweep.
    const appealTimes = (await this.prisma.suspensionAppeal.findMany({ where: { userId: user.id, createdAt: { gte: user.suspendedAt } }, select: { createdAt: true } })).map((appeal) => appeal.createdAt);
    if (!clockStopped({ suspendedAt: user.suspendedAt, contactedAt: user.suspensionContactedAt, appealTimes }) && Date.now() > banDeadline(user.suspendedAt).getTime()) {
      // Banned only if the ban really happened; if it lost a race (contact marked, appeal in time) re-read and carry on.
      const banned = await this.suspension.banOverdue(user.id).then(() => true, () => false);
      const fresh = await this.prisma.user.findUnique({ where: { id: user.id }, select: { bannedAt: true, suspendedAt: true } });
      if (banned || fresh?.bannedAt) throw accountBanned();
      if (!fresh?.suspendedAt) throw new ConflictException({ code: "NOT_SUSPENDED", message: "This account is not suspended." });
    }

    if (await this.prisma.suspensionAppeal.findFirst({ where: { userId: user.id, status: "PENDING" }, select: { id: true } })) {
      throw new ConflictException({ code: "APPEAL_ALREADY_OPEN", message: "You already have an appeal waiting for review." });
    }
    const today = await this.prisma.suspensionAppeal.count({ where: { userId: user.id, createdAt: { gte: new Date(Date.now() - DAY_MS) } } });
    if (today >= APPEALS_PER_DAY) throw new HttpException({ code: "WRITE_LIMIT", message: "You have sent several appeals today. Try again tomorrow." }, HttpStatus.TOO_MANY_REQUESTS);

    const images = validateImages(files);
    if (images.length && !this.storage.isConfigured) throw storageNotConfigured();
    const keys: string[] = [];
    for (const image of images) {
      const key = `appeal-evidence/${user.id}/${randomUUID()}.${image.extension}`;
      await this.storage.put(key, image.buffer, image.mime);
      keys.push(key);
    }
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        // Lock the account, then look again: a ban made at the deadline (which locks it too) either happened first — and this is refused — or sees this appeal and does not ban.
        await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${user.id}::uuid FOR UPDATE`;
        const fresh = await tx.user.findUnique({ where: { id: user.id }, select: { bannedAt: true, suspendedAt: true } });
        if (fresh?.bannedAt) throw accountBanned();
        if (!fresh?.suspendedAt) throw new ConflictException({ code: "NOT_SUSPENDED", message: "This account is not suspended." });
        return tx.suspensionAppeal.create({ data: { userId: user.id, message: input.message, imageKeys: keys, suspendedAt: fresh.suspendedAt }, select: { id: true } });
      });
      await this.audit.record({ actorId: user.id, action: "appeal.submitted", targetType: "USER", targetId: user.id, metadata: { appealId: created.id, images: keys.length, by: "user" } });
      return created;
    } catch (error) {
      await Promise.all(keys.map((key) => this.storage.delete(key).catch(() => undefined)));
      if (typeof error === "object" && error && "code" in error && (error as { code: unknown }).code === "P2002") {
        throw new ConflictException({ code: "APPEAL_ALREADY_OPEN", message: "You already have an appeal waiting for review." });
      }
      throw error;
    }
  }

  // ---- admin ----------------------------------------------------------------

  async list(query: ListAppealsQuery, viewerId?: string) {
    const where = { status: query.status };
    const [rows, total] = await Promise.all([
      this.prisma.suspensionAppeal.findMany({
        where,
        orderBy: { createdAt: query.status === "PENDING" ? "asc" : "desc" },
        skip: (query.page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        include: { user: { select: { id: true, email: true, displayName: true, suspendedAt: true, suspendedReason: true, suspendedById: true, bannedAt: true } } },
      }),
      this.prisma.suspensionAppeal.count({ where }),
    ]);
    const userIds = [...new Set(rows.map((row) => row.userId))];
    const reports = userIds.length
      ? await this.prisma.report.findMany({
          where: { targetType: "USER", targetId: { in: userIds } },
          orderBy: { createdAt: "desc" },
          select: { id: true, targetId: true, reason: true, details: true, status: true, createdAt: true, evidenceImageKeys: true, evidenceRefs: true, reporter: { select: { id: true, displayName: true, email: true } } },
        })
      : [];
    return {
      page: query.page,
      pageSize: PAGE_SIZE,
      total,
      items: rows.map((row) => ({
        id: row.id,
        status: row.status,
        message: row.message,
        imageCount: row.imageKeys.length,
        createdAt: row.createdAt.toISOString(),
        decidedAt: row.decidedAt?.toISOString() ?? null,
        decisionReason: row.decisionReason,
        user: { id: row.user.id, email: row.user.email, displayName: row.user.displayName },
        suspension: row.user.suspendedAt
          ? { at: row.user.suspendedAt.toISOString(), reason: row.user.suspendedReason, automatic: row.user.suspendedById === null, banned: row.user.bannedAt !== null }
          : null,
        // An admin never sees who reported them.
        reports: (row.userId === viewerId ? [] : reports.filter((report) => report.targetId === row.userId))
          .slice(0, 20)
          .map((report) => ({
            id: report.id,
            reason: report.reason,
            details: report.details,
            status: report.status,
            createdAt: report.createdAt.toISOString(),
            evidence: { images: report.evidenceImageKeys.length, refs: report.evidenceRefs ?? [] },
            reporter: report.reporter,
          })),
      })),
    };
  }

  /** Approve = lift the suspension; reject = it stays (the 30-day clock is NOT restarted). Either way the person is told, never who reported. */
  async decide(admin: AuthenticatedUser, appealId: string, input: DecideAppeal) {
    const appeal = await this.prisma.suspensionAppeal.findUnique({ where: { id: appealId }, select: { id: true, userId: true, status: true } });
    if (!appeal) throw new NotFoundException({ code: "APPEAL_NOT_FOUND", message: "No such appeal." });
    if (appeal.status !== "PENDING") throw new ConflictException({ code: "APPEAL_DECIDED", message: "This appeal has already been decided." });

    if (input.decision === "APPROVE") {
      // Lifting also marks the pending appeal approved (same transaction) and sends the "appeal approved" notice.
      await this.suspension.unsuspend(admin, appeal.userId, { reason: input.reason, viaAppealId: appealId });
      await this.audit.record({ actorId: admin.id, action: "appeal.approved", targetType: "USER", targetId: appeal.userId, reason: input.reason, metadata: { appealId } });
      return { status: "APPROVED" as const };
    }

    const claimed = await this.prisma.suspensionAppeal.updateMany({ where: { id: appealId, status: "PENDING" }, data: { status: "REJECTED", decidedById: admin.id, decidedAt: new Date(), decisionReason: input.reason } });
    if (claimed.count !== 1) throw new ConflictException({ code: "APPEAL_DECIDED", message: "This appeal has already been decided." });
    await this.audit.record({ actorId: admin.id, action: "appeal.rejected", targetType: "USER", targetId: appeal.userId, reason: input.reason, metadata: { appealId } });
    await this.notices.appealDecided(appeal.userId, false, input.reason);
    return { status: "REJECTED" as const };
  }

  async imageUrl(admin: AuthenticatedUser, appealId: string, index: number) {
    const appeal = await this.prisma.suspensionAppeal.findUnique({ where: { id: appealId }, select: { userId: true, imageKeys: true } });
    const key = appeal?.imageKeys[index];
    if (!appeal || !key) throw new NotFoundException({ code: "IMAGE_NOT_FOUND", message: "Image not found." });
    await this.audit.record({ actorId: admin.id, action: "appeal.evidence.view", targetType: "USER", targetId: appeal.userId, metadata: { appealId, index } });
    return { url: await this.storage.getSignedReadUrl(key, EVIDENCE_URL_TTL_SECONDS), expiresInSeconds: EVIDENCE_URL_TTL_SECONDS };
  }
}

/** Images only (PNG, JPEG, WebP by their bytes, not their names), up to three, each under the size limit. */
export function validateImages(files: UploadedImage[]): { buffer: Buffer; mime: string; extension: string }[] {
  if (files.length > EVIDENCE_MAX_IMAGES) throw new UnprocessableEntityException({ code: "TOO_MANY_IMAGES", message: `Up to ${EVIDENCE_MAX_IMAGES} images.` });
  return files.map((file) => {
    if (!file.buffer?.length) throw new UnprocessableEntityException({ code: "UNSUPPORTED_FILE", message: "Only PNG, JPEG or WebP images are accepted." });
    if (file.size > EVIDENCE_MAX_IMAGE_BYTES) throw new UnprocessableEntityException({ code: "IMAGE_TOO_LARGE", message: "Each image can be up to 3 MB." });
    const type = detectAvatarType(file.buffer);
    if (!type) throw new UnprocessableEntityException({ code: "UNSUPPORTED_FILE", message: "Only PNG, JPEG or WebP images are accepted." });
    return { buffer: file.buffer, mime: type.mime, extension: type.extension };
  });
}
