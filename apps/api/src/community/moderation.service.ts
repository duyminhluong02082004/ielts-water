import { ConflictException, ForbiddenException, HttpException, HttpStatus, Inject, Injectable, NotFoundException, UnprocessableEntityException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { Prisma } from "../generated/prisma/client";
import { validateImages, type UploadedImage } from "../admin/appeals.service";
import { AutoLockService } from "../admin/auto-lock.service";
import { EVIDENCE_URL_TTL_SECONDS } from "../admin/moderation.constants";
import { ModerationNoticeService } from "../admin/moderation-notices.service";
import { UserSuspensionService } from "../admin/user-suspension.service";
import { STORAGE_SERVICE, storageNotConfigured, type StorageService } from "../storage/storage.service";
import { AuditLogService } from "../common/audit/audit-log.service";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/current-user";
import type { CreateReport, CreateUserReport, EvidenceRef, ModerationAction } from "./community.schema";
import { DAY_MS, excerpt, WRITE_LIMITS } from "./community.rules";
import { toAuthor } from "./community.service";

type TargetType = "POST" | "COMMENT" | "USER";

export type HiddenItem = {
  type: "post" | "comment";
  id: string;
  excerpt: string;
  /** The post itself, or the post a comment belongs to. */
  post: { id: string; title: string | null };
  author: { id: string; displayName: string };
  hiddenAt: string;
  hiddenBy: { id: string; displayName: string } | null;
  reason: string | null;
  reportCount: number;
};

export type ReportQueueItem = {
  targetType: TargetType;
  targetId: string;
  /** What is reported, as the moderator needs to judge it. */
  target: { title: string | null; body: string; author: { id: string; displayName: string } | null; moderationStatus: string | null; postId: string | null } | null;
  /** `reporter` and `evidence` are only ever sent to staff (this queue is ADMIN / MODERATOR only). */
  reports: { id: string; reason: string; details: string | null; createdAt: string; evidence: { images: number; refs: EvidenceRef[] }; reporter: { id: string; displayName: string | null; email: string | null } | null }[];
  firstReportedAt: string;
  /** True when this viewer must not see who reported or what evidence there is (reports about themselves, or — for a moderator — about staff): the item is a neutral notice with no reports. */
  redacted: boolean;
  /** For a report about a person: their role and whether the account is already locked, and by whom. */
  account: { role: string; suspended: boolean; automatic: boolean; banned: boolean } | null;
};

/**
 * SOC-01 — reports from learners and the moderator's queue. A report is about
 * a target, not a person's word against another's: the queue groups every
 * open report on one target, and a moderator's decision closes them all and
 * is written to the audit log with its reason.
 *
 * The queue is staff-only (ADMIN or MODERATOR, enforced at the route), and
 * staff see who reported (a moderator the name, an admin the email too) and the evidence — that is what lets them tell a real
 * report from a pile-on. Nobody else ever does: not the reported person, not
 * other learners (ADM-01).
 */
@Injectable()
export class ModerationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
    private readonly suspension: UserSuspensionService,
    private readonly notices: ModerationNoticeService,
    private readonly autoLock: AutoLockService,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
  ) {}

  async report(user: AuthenticatedUser, input: CreateReport): Promise<{ id: string }> {
    const daily = await this.prisma.report.count({ where: { reporterId: user.id, createdAt: { gte: new Date(Date.now() - DAY_MS) } } });
    if (daily >= WRITE_LIMITS.reportsPerDay) throw new HttpException({ code: "WRITE_LIMIT", message: "Bạn đã gửi nhiều báo cáo hôm nay. Hãy thử lại vào ngày mai." }, HttpStatus.TOO_MANY_REQUESTS);
    const authorId = await this.targetAuthor(input.targetType, input.targetId);
    if (authorId === user.id) throw new UnprocessableEntityException({ code: "OWN_CONTENT", message: "You cannot report yourself." });

    const existing = await this.prisma.report.findUnique({
      where: { reporterId_targetType_targetId: { reporterId: user.id, targetType: input.targetType, targetId: input.targetId } },
      select: { id: true },
    });
    if (existing) throw new ConflictException({ code: "ALREADY_REPORTED", message: "You have already reported this." });
    const created = await this.prisma.report.create({
      data: { reporterId: user.id, targetType: input.targetType, targetId: input.targetId, reason: input.reason, details: input.details || null },
      select: { id: true },
    });
    return created;
  }

  /**
   * ADM-01 — report a person. Needs a reason, a detail text AND evidence:
   * screenshots (up to 3, images only, stored privately) and/or references to
   * in-platform content that really involves the reported person. One report
   * per reporter per person; a dismissed one may be filed again (it reopens),
   * an open or upheld one may not. After the report is stored the person is
   * told (throttled, without any reporter detail) and the automatic-lock rule
   * is evaluated.
   */
  async reportUser(user: AuthenticatedUser, input: CreateUserReport, files: UploadedImage[]): Promise<{ id: string }> {
    const daily = await this.prisma.report.count({ where: { reporterId: user.id, createdAt: { gte: new Date(Date.now() - DAY_MS) } } });
    if (daily >= WRITE_LIMITS.reportsPerDay) throw new HttpException({ code: "WRITE_LIMIT", message: "Bạn đã gửi nhiều báo cáo hôm nay. Hãy thử lại vào ngày mai." }, HttpStatus.TOO_MANY_REQUESTS);
    if (input.targetId === user.id) throw new UnprocessableEntityException({ code: "OWN_CONTENT", message: "You cannot report yourself." });
    await this.targetAuthor("USER", input.targetId);

    const existing = await this.prisma.report.findUnique({
      where: { reporterId_targetType_targetId: { reporterId: user.id, targetType: "USER", targetId: input.targetId } },
      select: { id: true, status: true, evidenceImageKeys: true },
    });
    if (existing && existing.status !== "DISMISSED") throw new ConflictException({ code: "ALREADY_REPORTED", message: "You have already reported this person." });

    const images = validateImages(files);
    if (images.length + input.refs.length === 0) throw new UnprocessableEntityException({ code: "EVIDENCE_REQUIRED", message: "Attach at least one screenshot or a reference to the content involved." });
    await this.assertRefs(user.id, input.targetId, input.refs);
    if (images.length && !this.storage.isConfigured) throw storageNotConfigured();

    const keys: string[] = [];
    for (const image of images) {
      const key = `report-evidence/${user.id}/${randomUUID()}.${image.extension}`;
      await this.storage.put(key, image.buffer, image.mime);
      keys.push(key);
    }
    const evidence = { evidenceImageKeys: keys, evidenceRefs: input.refs, hasEvidence: true };
    let report: { id: string };
    try {
      if (existing) {
        // Reopening is a guarded write: of two simultaneous re-files, only the one that still finds it DISMISSED wins.
        const reopened = await this.prisma.report.updateMany({ where: { id: existing.id, status: "DISMISSED" }, data: { ...evidence, reason: input.reason, details: input.details, status: "PENDING", resolvedById: null, resolution: null, createdAt: new Date() } });
        if (reopened.count !== 1) {
          await Promise.all(keys.map((key) => this.storage.delete(key).catch(() => undefined)));
          throw new ConflictException({ code: "ALREADY_REPORTED", message: "You have already reported this person." });
        }
        report = { id: existing.id };
      } else report = await this.prisma.report.create({ data: { reporterId: user.id, targetType: "USER", targetId: input.targetId, reason: input.reason, details: input.details, ...evidence }, select: { id: true } });
    } catch (error) {
      if (error instanceof ConflictException) throw error;
      await Promise.all(keys.map((key) => this.storage.delete(key).catch(() => undefined)));
      // Two requests from the same person at once: the unique (reporter, target) index decides.
      if (typeof error === "object" && error && "code" in error && (error as { code: unknown }).code === "P2002") {
        throw new ConflictException({ code: "ALREADY_REPORTED", message: "You have already reported this person." });
      }
      throw error;
    }
    if (existing) await Promise.all(existing.evidenceImageKeys.map((key) => this.storage.delete(key).catch(() => undefined)));

    await this.notices.reported(input.targetId);
    await this.autoLock.evaluate(input.targetId);
    return report;
  }

  /** Each reference must exist and really involve the reported person (their post or comment; a lesson between them and the reporter). */
  private async assertRefs(reporterId: string, targetId: string, refs: EvidenceRef[]): Promise<void> {
    const ids = (kind: EvidenceRef["kind"]) => [...new Set(refs.filter((ref) => ref.kind === kind).map((ref) => ref.id))];
    const [posts, comments, bookings] = await Promise.all([
      ids("POST").length ? this.prisma.post.count({ where: { id: { in: ids("POST") }, authorId: targetId, deletedAt: null, visibility: "PUBLIC" } }) : 0,
      ids("COMMENT").length ? this.prisma.comment.count({ where: { id: { in: ids("COMMENT") }, authorId: targetId, deletedAt: null } }) : 0,
      ids("BOOKING").length
        ? this.prisma.booking.count({
            where: { id: { in: ids("BOOKING") }, OR: [{ learnerId: reporterId, tutorProfile: { userId: targetId } }, { learnerId: targetId, tutorProfile: { userId: reporterId } }] },
          })
        : 0,
    ]);
    if (posts !== ids("POST").length || comments !== ids("COMMENT").length || bookings !== ids("BOOKING").length) {
      throw new UnprocessableEntityException({ code: "EVIDENCE_INVALID", message: "A referenced post, comment or booking does not exist or does not involve this person." });
    }
  }

  /** A short-lived signed link to one screenshot of a report — staff only, and every view is audited like a tutor document. */
  async evidenceUrl(staff: AuthenticatedUser, reportId: string, index: number) {
    const report = await this.prisma.report.findUnique({ where: { id: reportId }, select: { targetType: true, targetId: true, evidenceImageKeys: true } });
    const key = report?.evidenceImageKeys[index];
    if (!report || !key) throw new NotFoundException({ code: "EVIDENCE_NOT_FOUND", message: "Evidence not found." });
    // Evidence about yourself (or, for a moderator, about staff) is never shown to you.
    if (report.targetType === "USER" && (await this.hiddenFrom(staff, report.targetId))) throw new ForbiddenException({ code: "INSUFFICIENT_ROLE", message: "You cannot view evidence about this person." });
    await this.audit.record({ actorId: staff.id, action: "report.evidence.view", targetType: "REPORT", targetId: reportId, metadata: { index, reportedUserId: report.targetId } });
    return { url: await this.storage.getSignedReadUrl(key, EVIDENCE_URL_TTL_SECONDS), expiresInSeconds: EVIDENCE_URL_TTL_SECONDS };
  }

  /** Whether `viewer` must not see who reported `userId`, nor the evidence: themselves always; staff accounts too when the viewer is only a moderator. */
  private async hiddenFrom(viewer: AuthenticatedUser, userId: string): Promise<boolean> {
    if (userId === viewer.id) return true;
    if (viewer.role === "ADMIN") return false;
    const subject = await this.prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    return subject?.role === "ADMIN" || subject?.role === "MODERATOR";
  }

  async queue(status: "PENDING" | "REVIEWING" | "RESOLVED" | "DISMISSED", limit: number, viewer: AuthenticatedUser): Promise<ReportQueueItem[]> {
    const viewerRole = viewer.role;
    const reports = await this.prisma.report.findMany({
      where: { status },
      orderBy: { createdAt: "asc" },
      take: 500,
      select: { id: true, targetType: true, targetId: true, reason: true, details: true, createdAt: true, evidenceImageKeys: true, evidenceRefs: true, reporter: { select: { id: true, displayName: true, email: true } } },
    });
    const groups = new Map<string, typeof reports>();
    for (const report of reports) {
      const key = `${report.targetType}:${report.targetId}`;
      groups.set(key, [...(groups.get(key) ?? []), report]);
    }
    const items: ReportQueueItem[] = [];
    for (const group of [...groups.values()].slice(0, limit)) {
      const first = group[0];
      if (first.targetType === "USER" && (await this.hiddenFrom(viewer, first.targetId))) {
        // A neutral notice: no reporter, no evidence, no counts, no target details.
        items.push({ targetType: "USER", targetId: first.targetId, target: null, reports: [], firstReportedAt: first.createdAt.toISOString(), redacted: true, account: null });
        continue;
      }
      items.push({
        targetType: first.targetType,
        targetId: first.targetId,
        target: await this.describe(first.targetType, first.targetId),
        reports: group.map((report) => ({
          id: report.id,
          reason: report.reason,
          details: report.details,
          createdAt: report.createdAt.toISOString(),
          evidence: { images: report.evidenceImageKeys.length, refs: (report.evidenceRefs ?? []) as EvidenceRef[] },
          // Reports about posts and comments stay anonymous to moderators (SOC-01); a report about a person shows its reporter to staff (ADM-01).
          reporter: report.targetType === "USER" ? { id: report.reporter.id, displayName: report.reporter.displayName, email: viewerRole === "ADMIN" ? report.reporter.email : null } : null,
        })),
        firstReportedAt: first.createdAt.toISOString(),
        redacted: false,
        account: first.targetType === "USER" ? await this.accountState(first.targetId) : null,
      });
    }
    return items;
  }

  /**
   * SOC-04 — everything currently hidden (not deleted by its author, and for a
   * comment, on a post that still exists), newest hide first. The order is
   * (hiddenAt desc, type, id) and `cursor` is a keyset over exactly that, so a
   * restore between two pages never skips or repeats a row, and there is no cap.
   * hiddenAt, who and why come from the latest `community.hide` audit entry (no
   * extra columns); content hidden some other way falls back to its last update.
   * Only a count of reports is shown, never who reported. Only the first
   * characters of a body are read from the database. If the hidden set ever
   * grows large, a partial index on the HIDDEN rows (and one on AuditLog
   * (action, targetType, targetId, createdAt)) can be added; no migration now.
   */
  async hidden(query: { type?: "post" | "comment"; cursor?: string; limit: number }): Promise<{ items: HiddenItem[]; nextCursor: string | null }> {
    const after = decodeHiddenCursor(query.cursor);
    const latestHide = (kind: "POST" | "COMMENT", alias: string) =>
      Prisma.sql`(SELECT a."createdAt" FROM "AuditLog" a WHERE a.action = 'community.hide' AND a."targetType" = ${kind} AND a."targetId" = ${Prisma.raw(alias)}.id::text ORDER BY a."createdAt" DESC LIMIT 1)`;
    const postRows = Prisma.sql`SELECT 'post' AS type, p.id::text AS id, COALESCE(${latestHide("POST", "p")}, p."updatedAt") AS "hiddenAt", p."authorId"::text AS "authorId", p.id::text AS "postId", LEFT(p.body, 400) AS body
      FROM "Post" p WHERE p."moderationStatus" = 'HIDDEN' AND p."deletedAt" IS NULL`;
    const commentRows = Prisma.sql`SELECT 'comment' AS type, c.id::text AS id, COALESCE(${latestHide("COMMENT", "c")}, c."updatedAt") AS "hiddenAt", c."authorId"::text AS "authorId", c."postId"::text AS "postId", LEFT(c.body, 400) AS body
      FROM "Comment" c JOIN "Post" cp ON cp.id = c."postId" WHERE c."moderationStatus" = 'HIDDEN' AND c."deletedAt" IS NULL AND cp."deletedAt" IS NULL`;
    const source = query.type === "post" ? postRows : query.type === "comment" ? commentRows : Prisma.sql`${postRows} UNION ALL ${commentRows}`;
    const keyset = after
      ? Prisma.sql`WHERE r."hiddenAt" < ${after.hiddenAt}::timestamptz OR (r."hiddenAt" = ${after.hiddenAt}::timestamptz AND (r.type > ${after.type} OR (r.type = ${after.type} AND r.id > ${after.id})))`
      : Prisma.empty;
    const rows = await this.prisma.$queryRaw<{ type: "post" | "comment"; id: string; hiddenAt: Date; authorId: string; postId: string; body: string }[]>`
      SELECT * FROM (${source}) r ${keyset} ORDER BY r."hiddenAt" DESC, r.type ASC, r.id ASC LIMIT ${query.limit + 1}`;
    const page = rows.slice(0, query.limit);
    if (page.length === 0) return { items: [], nextCursor: null };

    const ids = (kind: "post" | "comment") => page.filter((row) => row.type === kind).map((row) => row.id);
    const targetIds = page.map((row) => row.id);
    const [authors, posts, entries, reportGroups] = await Promise.all([
      this.prisma.user.findMany({ where: { id: { in: [...new Set(page.map((row) => row.authorId))] } }, select: { id: true, displayName: true } }),
      this.prisma.post.findMany({ where: { id: { in: [...new Set(page.map((row) => row.postId))] } }, select: { id: true, title: true } }),
      this.prisma.auditLog.findMany({
        where: { action: "community.hide", targetType: { in: ["POST", "COMMENT"] }, targetId: { in: targetIds } },
        orderBy: { createdAt: "desc" },
        select: { targetType: true, targetId: true, reason: true, actor: { select: { id: true, displayName: true } } },
      }),
      this.prisma.report.groupBy({ by: ["targetType", "targetId"], where: { OR: [{ targetType: "POST", targetId: { in: ids("post") } }, { targetType: "COMMENT", targetId: { in: ids("comment") } }] }, _count: { _all: true } }),
    ]);
    const authorOf = new Map(authors.map((user) => [user.id, user]));
    const titleOf = new Map(posts.map((post) => [post.id, post.title]));
    const latest = new Map<string, (typeof entries)[number]>();
    for (const entry of entries) if (!latest.has(`${entry.targetType}:${entry.targetId}`)) latest.set(`${entry.targetType}:${entry.targetId}`, entry);
    const counts = new Map(reportGroups.map((group) => [`${group.targetType}:${group.targetId}`, group._count._all]));

    const items: HiddenItem[] = page.map((row) => {
      const key = `${row.type === "post" ? "POST" : "COMMENT"}:${row.id}`;
      const entry = latest.get(key);
      const title = titleOf.get(row.postId) ?? null;
      return {
        type: row.type,
        id: row.id,
        excerpt: row.body ? excerpt(row.body, 200).text : (title ?? ""),
        post: { id: row.postId, title },
        author: { id: row.authorId, displayName: nameOf(authorOf.get(row.authorId)?.displayName ?? null) },
        hiddenAt: row.hiddenAt.toISOString(),
        hiddenBy: entry?.actor ? { id: entry.actor.id, displayName: nameOf(entry.actor.displayName) } : null,
        reason: entry?.reason ?? null,
        reportCount: counts.get(key) ?? 0,
      };
    });
    const last = items[items.length - 1];
    return { items, nextCursor: rows.length > query.limit ? Buffer.from(JSON.stringify({ h: last.hiddenAt, t: last.type, i: last.id })).toString("base64url") : null };
  }

  private async accountState(userId: string): Promise<ReportQueueItem["account"]> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { role: true, suspendedAt: true, suspendedById: true, bannedAt: true } });
    return user ? { role: user.role, suspended: user.suspendedAt !== null, automatic: user.suspendedAt !== null && user.suspendedById === null, banned: user.bannedAt !== null } : null;
  }

  /**
   * HIDE / RESTORE change what learners see; DISMISS leaves the content as it
   * is. Either way every open report on the target is closed and the action
   * is audited. For a report about a PERSON (ADM-01): DISMISS closes the
   * reports, ESCALATE hands them to an admin (a moderator's other choice), and
   * SUSPEND — admins only — locks the account through the same service as the
   * admin's user page, linking the open reports (or, for an account the system
   * already locked, confirming that lock). HIDE / RESTORE make no sense for a person.
   */
  async act(moderator: AuthenticatedUser, input: ModerationAction): Promise<{ closedReports: number; escalatedReports?: number }> {
    if (input.targetType === "USER") return this.actOnUser(moderator, input);
    if (input.action === "ESCALATE" || input.action === "SUSPEND") {
      throw new UnprocessableEntityException({ code: "NOT_SUPPORTED", message: "Only reports about a person can be escalated or lead to a suspension." });
    }
    await this.targetAuthor(input.targetType, input.targetId);

    const closedReports = await this.prisma.$transaction(async (tx) => {
      if (input.action !== "DISMISS") {
        const moderationStatus = input.action === "HIDE" ? "HIDDEN" : "VISIBLE";
        // A second HIDE would only move the item in the hidden list (SOC-04) and add a duplicate audit entry; the first hide stands.
        if (input.action === "HIDE") {
          const current = input.targetType === "POST" ? await tx.post.findUnique({ where: { id: input.targetId }, select: { moderationStatus: true } }) : await tx.comment.findUnique({ where: { id: input.targetId }, select: { moderationStatus: true } });
          if (current?.moderationStatus === "HIDDEN") throw new ConflictException({ code: "ALREADY_HIDDEN", message: "This is already hidden." });
        }
        if (input.targetType === "POST") {
          await tx.post.update({ where: { id: input.targetId }, data: { moderationStatus } });
        } else {
          const comment = await tx.comment.update({ where: { id: input.targetId }, data: { moderationStatus }, select: { postId: true } });
          await tx.post.update({
            where: { id: comment.postId },
            data: { commentCount: await tx.comment.count({ where: { postId: comment.postId, deletedAt: null, moderationStatus: "VISIBLE" } }) },
          });
        }
      }
      const closed = await tx.report.updateMany({
        where: { targetType: input.targetType, targetId: input.targetId, status: { in: ["PENDING", "REVIEWING"] } },
        data: { status: input.action === "DISMISS" ? "DISMISSED" : "RESOLVED", resolvedById: moderator.id, resolution: input.reason },
      });
      return closed.count;
    });

    await this.audit.record({
      actorId: moderator.id,
      action: `community.${input.action.toLowerCase()}`,
      targetType: input.targetType,
      targetId: input.targetId,
      reason: input.reason,
      metadata: { closedReports },
    });
    return { closedReports };
  }

  private async actOnUser(moderator: AuthenticatedUser, input: ModerationAction): Promise<{ closedReports: number; escalatedReports?: number }> {
    if (input.action === "HIDE" || input.action === "RESTORE") {
      throw new UnprocessableEntityException({ code: "NOT_SUPPORTED", message: "A person is dismissed, escalated or suspended — not hidden." });
    }
    await this.targetAuthor("USER", input.targetId);

    // Nobody rules on reports about themselves, and reports about staff (ADMIN / MODERATOR) are an admin's to dismiss, escalate or act on.
    if (input.targetId === moderator.id) throw new ForbiddenException({ code: "CANNOT_ACT_ON_SELF", message: "You cannot act on reports about yourself." });
    const subject = await this.prisma.user.findUnique({ where: { id: input.targetId }, select: { role: true } });
    if ((subject?.role === "ADMIN" || subject?.role === "MODERATOR") && moderator.role !== "ADMIN") {
      throw new ForbiddenException({ code: "INSUFFICIENT_ROLE", message: "Only an admin can act on reports about staff." });
    }

    if (input.action === "SUSPEND") {
      if (moderator.role !== "ADMIN") throw new ForbiddenException({ code: "INSUFFICIENT_ROLE", message: "Only an admin can suspend an account." });
      const target = await this.prisma.user.findUnique({ where: { id: input.targetId }, select: { suspendedAt: true, suspendedById: true } });
      if (target?.suspendedAt && target.suspendedById === null) return this.suspension.confirmAutoSuspension(moderator, input.targetId, input.reason);
      const open = await this.prisma.report.findMany({ where: { targetType: "USER", targetId: input.targetId, status: { in: ["PENDING", "REVIEWING"] } }, select: { id: true } });
      const result = await this.suspension.suspend(moderator, input.targetId, { reason: input.reason, reportIds: open.map((report) => report.id) });
      return { closedReports: result.closedReports };
    }

    if (input.action === "ESCALATE") {
      const escalated = await this.prisma.report.updateMany({ where: { targetType: "USER", targetId: input.targetId, status: "PENDING" }, data: { status: "REVIEWING", resolvedById: moderator.id, resolution: input.reason } });
      await this.audit.record({ actorId: moderator.id, action: "community.escalate", targetType: "USER", targetId: input.targetId, reason: input.reason, metadata: { escalatedReports: escalated.count } });
      return { closedReports: 0, escalatedReports: escalated.count };
    }

    // A suspended account's reports are weighed by an admin. For a moderator the check and the write happen together with the user row locked (a suspension locks it too), and only PENDING reports are touched; an admin dismisses PENDING and REVIEWING ones.
    const closed = await this.prisma.$transaction(async (tx) => {
      if (moderator.role !== "ADMIN") {
        await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${input.targetId}::uuid FOR UPDATE`;
        const current = await tx.user.findUnique({ where: { id: input.targetId }, select: { suspendedAt: true } });
        if (current?.suspendedAt) throw new ForbiddenException({ code: "INSUFFICIENT_ROLE", message: "Only an admin can dismiss reports about a suspended account." });
      }
      return tx.report.updateMany({
        where: { targetType: "USER", targetId: input.targetId, status: moderator.role === "ADMIN" ? { in: ["PENDING", "REVIEWING"] } : "PENDING" },
        data: { status: "DISMISSED", resolvedById: moderator.id, resolution: input.reason },
      });
    });
    await this.audit.record({ actorId: moderator.id, action: "community.dismiss", targetType: "USER", targetId: input.targetId, reason: input.reason, metadata: { closedReports: closed.count } });
    return { closedReports: closed.count };
  }

  /** The audit trail of a target. For a person the viewer is hidden from (themselves; staff for a moderator) only neutral entries are returned: no metadata, which holds report ids and counts, and no reasons. */
  async history(targetType: TargetType, targetId: string, viewer: AuthenticatedUser) {
    const entries = await this.audit.list(targetType, targetId);
    if (targetType !== "USER" || !(await this.hiddenFrom(viewer, targetId))) return entries;
    return entries.map((entry) => ({ ...entry, reason: null, metadata: null }));
  }

  /** The author of the target, which also proves the target exists. */
  private async targetAuthor(type: TargetType, id: string): Promise<string> {
    if (type === "POST") {
      const post = await this.prisma.post.findUnique({ where: { id }, select: { authorId: true, deletedAt: true } });
      if (post && !post.deletedAt) return post.authorId;
    } else if (type === "COMMENT") {
      const comment = await this.prisma.comment.findUnique({ where: { id }, select: { authorId: true, deletedAt: true } });
      if (comment && !comment.deletedAt) return comment.authorId;
    } else {
      const user = await this.prisma.user.findUnique({ where: { id }, select: { id: true } });
      if (user) return user.id;
    }
    throw new NotFoundException({ code: "TARGET_NOT_FOUND", message: "What you reported does not exist." });
  }

  private async describe(type: TargetType, id: string): Promise<ReportQueueItem["target"]> {
    const authorSelect = { id: true, displayName: true, avatarKey: true, avatarUpdatedAt: true, createdAt: true } as const;
    if (type === "POST") {
      const post = await this.prisma.post.findUnique({ where: { id }, select: { title: true, body: true, moderationStatus: true, deletedAt: true, author: { select: authorSelect } } });
      if (!post || post.deletedAt) return null;
      return { title: post.title, body: excerpt(post.body, 1200).text, author: pick(toAuthor(post.author)), moderationStatus: post.moderationStatus, postId: id };
    }
    if (type === "COMMENT") {
      const comment = await this.prisma.comment.findUnique({ where: { id }, select: { body: true, postId: true, moderationStatus: true, deletedAt: true, author: { select: authorSelect } } });
      if (!comment || comment.deletedAt) return null;
      return { title: null, body: excerpt(comment.body, 1200).text, author: pick(toAuthor(comment.author)), moderationStatus: comment.moderationStatus, postId: comment.postId };
    }
    const user = await this.prisma.user.findUnique({ where: { id }, select: authorSelect });
    return user ? { title: null, body: "", author: pick(toAuthor(user)), moderationStatus: null, postId: null } : null;
  }
}

function decodeHiddenCursor(raw: string | undefined): { hiddenAt: string; type: string; id: string } | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as { h?: unknown; t?: unknown; i?: unknown };
    if (typeof value.h === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value.h) && !Number.isNaN(Date.parse(value.h)) && (value.t === "post" || value.t === "comment") && typeof value.i === "string" && /^[0-9a-f-]{36}$/i.test(value.i)) return { hiddenAt: value.h, type: value.t, id: value.i };
  } catch {
    // fall through
  }
  throw new UnprocessableEntityException({ code: "BAD_CURSOR", message: "Invalid cursor." });
}

const nameOf = (name: string | null) => name?.trim() || "Học viên IELTS Water";

function pick(author: { id: string; displayName: string }) {
  return { id: author.id, displayName: author.displayName };
}
