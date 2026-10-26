import { ConflictException, HttpException, HttpStatus, Injectable, NotFoundException, UnprocessableEntityException } from "@nestjs/common";
import { AuditLogService } from "../common/audit/audit-log.service";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/current-user";
import type { CreateReport, ModerationAction } from "./community.schema";
import { DAY_MS, excerpt, WRITE_LIMITS } from "./community.rules";
import { toAuthor } from "./community.service";

type TargetType = "POST" | "COMMENT" | "USER";

export type ReportQueueItem = {
  targetType: TargetType;
  targetId: string;
  /** What is reported, as the moderator needs to judge it. */
  target: { title: string | null; body: string; author: { id: string; displayName: string } | null; moderationStatus: string | null; postId: string | null } | null;
  reports: { id: string; reason: string; details: string | null; createdAt: string }[];
  firstReportedAt: string;
};

/**
 * SOC-01 — reports from learners and the moderator's queue. A report is about
 * a target, not a person's word against another's: the queue groups every
 * open report on one target, and a moderator's decision closes them all and
 * is written to the audit log with its reason.
 *
 * Reporters are not shown to moderators here — a moderator judges the
 * content, and keeping the reporter out of the queue keeps reporting safe.
 */
@Injectable()
export class ModerationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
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

  async queue(status: "PENDING" | "REVIEWING" | "RESOLVED" | "DISMISSED", limit: number): Promise<ReportQueueItem[]> {
    const reports = await this.prisma.report.findMany({
      where: { status },
      orderBy: { createdAt: "asc" },
      take: 500,
      select: { id: true, targetType: true, targetId: true, reason: true, details: true, createdAt: true },
    });
    const groups = new Map<string, typeof reports>();
    for (const report of reports) {
      const key = `${report.targetType}:${report.targetId}`;
      groups.set(key, [...(groups.get(key) ?? []), report]);
    }
    const items: ReportQueueItem[] = [];
    for (const group of [...groups.values()].slice(0, limit)) {
      const first = group[0];
      items.push({
        targetType: first.targetType,
        targetId: first.targetId,
        target: await this.describe(first.targetType, first.targetId),
        reports: group.map((report) => ({ id: report.id, reason: report.reason, details: report.details, createdAt: report.createdAt.toISOString() })),
        firstReportedAt: first.createdAt.toISOString(),
      });
    }
    return items;
  }

  /**
   * HIDE / RESTORE change what learners see; DISMISS leaves the content as it
   * is. Either way every open report on the target is closed and the action
   * is audited. Suspending an account is not a community action (ADM-02).
   */
  async act(moderator: AuthenticatedUser, input: ModerationAction): Promise<{ closedReports: number }> {
    if (input.targetType === "USER" && input.action !== "DISMISS") {
      throw new UnprocessableEntityException({ code: "NOT_SUPPORTED", message: "Accounts are suspended from the admin area, not from the community queue." });
    }
    await this.targetAuthor(input.targetType, input.targetId);

    const closedReports = await this.prisma.$transaction(async (tx) => {
      if (input.action !== "DISMISS") {
        const moderationStatus = input.action === "HIDE" ? "HIDDEN" : "VISIBLE";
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

  history(targetType: TargetType, targetId: string) {
    return this.audit.list(targetType, targetId);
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

function pick(author: { id: string; displayName: string }) {
  return { id: author.id, displayName: author.displayName };
}
