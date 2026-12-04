import { ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/current-user";
import { contentSlugFor, type ContentSkill, type ContentStatus } from "../content-visibility/content-visibility.service";
import type { Prisma } from "../generated/prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { readingLessons } from "../reading/reading-content";
import type { ListContentQuery } from "./admin.schema";

const PAGE_SIZE = 25;
const DAY_MS = 86_400_000;

export const CONTENT_STATUS_LABELS: Record<ContentStatus, string> = {
  PUBLISHED: "Đang hiển thị",
  DRAFT: "Bản nháp",
  HIDDEN: "Đã ẩn",
  ARCHIVED: "Lưu trữ",
};

export const CONTENT_SKILL_LABELS: Record<ContentSkill, string> = { READING: "Reading", LISTENING: "Listening", WRITING: "Writing", SPEAKING: "Speaking" };

/** Reading and Listening have no archive state; Writing and Speaking do. */
const CAN_ARCHIVE: Record<ContentSkill, boolean> = { READING: false, LISTENING: false, WRITING: true, SPEAKING: true };

type Row = {
  slug: string;
  title: string;
  /** The filter key: writing `task1|task2`, speaking `part1|part2|part3|mock`. */
  type: string | null;
  typeLabel: string;
  detail: string;
  status: ContentStatus;
  updatedAt: Date | null;
};

export type ContentItem = {
  skill: ContentSkill;
  id: string;
  title: string;
  type: string | null;
  typeLabel: string;
  detail: string;
  status: ContentStatus;
  statusLabel: string;
  canArchive: boolean;
  attempts: { total: number; last30Days: number; inProgressLearners: number };
  updatedAt: string | null;
};

export type StatusChange = { item: ContentItem; changed: boolean; from: ContentStatus; inProgressLearners: number };

type Target = Row & { skill: ContentSkill };
type StatusInput = { status: "PUBLISHED" | "HIDDEN" | "ARCHIVED"; reason?: string };

/**
 * ADM-02 — the admin's view of what learners can see, and the one place that changes it.
 *
 * The four skills store content differently (a status column on three, an
 * override table for Reading's authored files), so each is first turned into
 * the same `Row` and everything else — filtering, paging, attempt counts,
 * guarded status changes, audit — is written once. Content catalogues are small
 * (tens to low hundreds of items), so a list is built in memory and paged
 * there; the attempt counts are three grouped queries per page request, not
 * per item.
 */
@Injectable()
export class AdminContentService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListContentQuery) {
    const all = await this.rows(query.skill);
    const needle = query.q?.toLowerCase();
    const filtered = all.filter(
      (row) =>
        (!query.status || row.status === query.status) &&
        (!query.type || row.type === query.type) &&
        (!needle || row.title.toLowerCase().includes(needle) || row.slug.toLowerCase().includes(needle)),
    );
    const start = (query.page - 1) * PAGE_SIZE;
    const pageRows = filtered.slice(start, start + PAGE_SIZE);
    const counts = await this.attemptCounts(query.skill, pageRows.map((row) => row.slug));

    return {
      skill: query.skill,
      page: query.page,
      pageSize: PAGE_SIZE,
      total: filtered.length,
      // Per-status totals for the whole skill (ignoring the status filter) so the tabs can show them.
      statusTotals: all.reduce<Record<string, number>>((totals, row) => ({ ...totals, [row.status]: (totals[row.status] ?? 0) + 1 }), {}),
      canArchive: CAN_ARCHIVE[query.skill],
      items: pageRows.map((row) => toItem(query.skill, row, counts)),
    };
  }

  /** One item, 404 when it does not exist. */
  async setStatus(admin: AuthenticatedUser, skill: ContentSkill, slug: string, input: StatusInput): Promise<StatusChange> {
    const catalogue = await this.rows(skill);
    const { moved, rejected } = await this.applyAll(admin, skill, catalogue, [slug], input, false);
    if (rejected.length > 0) throw rejected[0].error;
    const target = catalogue.find((row) => row.slug === slug)!;
    const after = (await this.find(skill, slug)) ?? { ...target, skill };
    const counts = await this.attemptCounts(skill, [slug]);
    const item = toItem(skill, after, counts);
    return { item, changed: moved.has(slug), from: moved.get(slug) ?? target.status, inProgressLearners: item.attempts.inProgressLearners };
  }

  /**
   * Several items in ONE transaction, one result each: a missing id or an unsupported change fails that
   * item only. The catalogue is loaded once and no attempt counts are computed (the list refresh does that).
   */
  async bulkSetStatus(admin: AuthenticatedUser, skill: ContentSkill, ids: string[], input: StatusInput) {
    const catalogue = await this.rows(skill);
    const { moved, rejected } = await this.applyAll(admin, skill, catalogue, ids, input, true);
    const failed = new Map(rejected.map((entry) => [entry.id, entry.error]));
    const results = ids.map((id) => {
      const error = failed.get(id);
      if (error) {
        const body = error.getResponse() as { code: string; message: string };
        return { id, ok: false, changed: false, error: { code: body.code, message: body.message } };
      }
      return { id, ok: true, changed: moved.has(id) };
    });
    return {
      status: input.status,
      changed: results.filter((result) => result.changed).length,
      unchanged: results.filter((result) => result.ok && !result.changed).length,
      failed: results.filter((result) => !result.ok).length,
      results,
    };
  }

  /**
   * The guarded writes for a set of items, with their audit rows, in one transaction. Items are grouped by
   * their current status and each group is one `updateMany ... WHERE slug IN (...) AND status = <that status>`
   * that returns exactly the rows it moved, so the audit `from` is the status the row really had when it was
   * moved (not a snapshot), and a row somebody else already moved is simply not reported as changed.
   */
  private async applyAll(admin: AuthenticatedUser, skill: ContentSkill, catalogue: Row[], ids: string[], input: StatusInput, bulk: boolean) {
    const rejected: { id: string; error: NotFoundException | UnprocessableEntityException | ConflictException }[] = [];
    const targets: Target[] = [];
    for (const id of ids) {
      const row = catalogue.find((candidate) => candidate.slug === id);
      if (!row) rejected.push({ id, error: new NotFoundException({ code: "CONTENT_NOT_FOUND", message: "Không tìm thấy nội dung này." }) });
      else if (input.status === "ARCHIVED" && !CAN_ARCHIVE[skill]) {
        rejected.push({ id, error: new UnprocessableEntityException({ code: "ARCHIVE_NOT_SUPPORTED", message: `${CONTENT_SKILL_LABELS[skill]} chưa hỗ trợ lưu trữ nội dung. Hãy dùng "Ẩn".` }) });
      } else if (input.status === "ARCHIVED" && row.status === "DRAFT") {
        // Never-released content is not archived: it would turn a 404 into a "retired" 410.
        rejected.push({ id, error: new UnprocessableEntityException({ code: "DRAFT_CANNOT_ARCHIVE", message: "Bản nháp chưa từng được phát hành nên không thể lưu trữ. Hãy hiển thị hoặc giữ nguyên." }) });
      } else targets.push({ ...row, skill });
    }

    const moved = new Map<string, ContentStatus>();
    if (targets.length > 0) {
      await this.prisma.$transaction(async (tx) => {
        const { changed, conflicts } = await this.writeBatch(tx, admin, skill, targets, input);
        for (const [slug, from] of changed) moved.set(slug, from);
        // Somebody else moved the row between our read and our guarded write: say so rather than "unchanged".
        for (const slug of conflicts) rejected.push({ id: slug, error: new ConflictException({ code: "CONTENT_CONFLICT", message: "Nội dung vừa được người khác thay đổi. Hãy tải lại danh sách rồi thử lại." }) });
        const byStatusTitle = new Map(targets.map((target) => [target.slug, target.title]));
        if (changed.size > 0) {
          await tx.auditLog.createMany({
            data: [...changed].map(([slug, from]) => ({
              actorId: admin.id,
              action: AUDIT_ACTION[input.status],
              targetType: "CONTENT",
              targetId: `${skill}:${slug}`,
              reason: input.reason?.trim() || null,
              metadata: { skill, slug, title: byStatusTitle.get(slug) ?? slug, from, to: input.status, ...(bulk ? { bulk: true } : {}) },
            })),
          });
        }
      });
    }
    return { moved, rejected };
  }

  /** Moves the targets; returns slug -> the status it was moved FROM, for the rows this call really changed. */
  private async writeBatch(tx: Prisma.TransactionClient, admin: AuthenticatedUser, skill: ContentSkill, targets: Target[], input: StatusInput): Promise<{ changed: Map<string, ContentStatus>; conflicts: string[] }> {
    const reason = input.reason?.trim() || null;
    const now = new Date();
    const changed = new Map<string, ContentStatus>();
    const slugs = targets.map((target) => target.slug);

    if (skill === "READING") {
      // Reading has two states: no row / hidden = false is shown, hidden = true is hidden.
      const key = { skill, contentId: { in: slugs } };
      if (input.status === "PUBLISHED") {
        const rows = await tx.contentVisibility.updateManyAndReturn({ where: { ...key, hidden: true }, data: { hidden: false, hiddenAt: null, reason, updatedById: admin.id }, select: { contentId: true } });
        for (const row of rows) changed.set(row.contentId, "HIDDEN");
      } else {
        const created = await tx.contentVisibility.createManyAndReturn({ data: slugs.map((contentId) => ({ skill, contentId, hidden: true, hiddenAt: now, reason, updatedById: admin.id })), skipDuplicates: true, select: { contentId: true } });
        for (const row of created) changed.set(row.contentId, "PUBLISHED");
        const shown = await tx.contentVisibility.updateManyAndReturn({ where: { ...key, hidden: false }, data: { hidden: true, hiddenAt: now, reason, updatedById: admin.id }, select: { contentId: true } });
        for (const row of shown) changed.set(row.contentId, "PUBLISHED");
      }
      return { changed, conflicts: [] };
    }

    // What each current status may move to. Hiding only takes a published (or archived) item down; a draft is
    // already out of sight and stays a draft. `hiddenAt` is set when an item leaves PUBLISHED (it starts the
    // 24 h grace window for drafts begun earlier), kept between HIDDEN and ARCHIVED, cleared when shown again.
    const canMove = (from: ContentStatus): boolean => {
      if (from === input.status) return false;
      if (input.status === "HIDDEN") return from === "PUBLISHED" || (from === "ARCHIVED" && CAN_ARCHIVE[skill]);
      return true;
    };
    // The status is read INSIDE the transaction, not taken from the catalogue snapshot the list was built from.
    const current = await this.currentStatuses(tx, skill, slugs);
    const groups = new Map<ContentStatus, string[]>();
    for (const slug of slugs) {
      const status = current.get(slug);
      if (status) groups.set(status, [...(groups.get(status) ?? []), slug]);
    }
    const conflicts: string[] = [];

    for (const [from, group] of groups) {
      if (!canMove(from) || (from === "DRAFT" && input.status === "ARCHIVED")) continue;
      const hiddenAt = input.status === "PUBLISHED" ? { hiddenAt: null } : from === "PUBLISHED" ? { hiddenAt: now } : {};
      const where = { slug: { in: group }, status: from as never };
      const data = { status: input.status as never, ...hiddenAt };
      const select = { slug: true } as const;
      const rows: { slug: string }[] = [];
      switch (skill) {
        case "LISTENING":
          rows.push(...(await tx.listeningTest.updateManyAndReturn({ where, data, select })));
          break;
        case "WRITING":
          rows.push(...(await tx.writingTask.updateManyAndReturn({ where, data, select })));
          break;
        case "SPEAKING":
          rows.push(...(await tx.speakingTopic.updateManyAndReturn({ where, data, select })), ...(await tx.speakingMockTest.updateManyAndReturn({ where, data, select })));
          break;
      }
      for (const row of rows) changed.set(row.slug, from);
      const done = new Set(rows.map((row) => row.slug));
      conflicts.push(...group.filter((slug) => !done.has(slug)));
    }
    return { changed, conflicts };
  }

  private async currentStatuses(tx: Prisma.TransactionClient, skill: ContentSkill, slugs: string[]): Promise<Map<string, ContentStatus>> {
    const where = { slug: { in: slugs } };
    const select = { slug: true, status: true } as const;
    const rows: { slug: string; status: ContentStatus }[] = [];
    if (skill === "LISTENING") rows.push(...(await tx.listeningTest.findMany({ where, select })));
    if (skill === "WRITING") rows.push(...(await tx.writingTask.findMany({ where, select })));
    if (skill === "SPEAKING") rows.push(...(await tx.speakingTopic.findMany({ where, select })), ...(await tx.speakingMockTest.findMany({ where, select })));
    return new Map(rows.map((row) => [row.slug, row.status]));
  }

  private async find(skill: ContentSkill, slug: string): Promise<Target | null> {
    // The slug uniquely names one item per skill (speaking topics and mock tests have disjoint prefixes).
    const row = (await this.rows(skill)).find((candidate) => candidate.slug === slug);
    return row ? { ...row, skill } : null;
  }

  private async rows(skill: ContentSkill): Promise<Row[]> {
    switch (skill) {
      case "READING": {
        const overrides = await this.prisma.contentVisibility.findMany({ where: { skill: "READING" }, select: { contentId: true, hidden: true, updatedAt: true } });
        const byId = new Map(overrides.map((row) => [row.contentId, row]));
        return readingLessons()
          .map((lesson): Row => {
            const override = byId.get(lesson.slug);
            const passages = new Set(lesson.paragraphs.map((paragraph) => paragraph.passageNumber)).size;
            return {
              slug: lesson.slug,
              title: lesson.title,
              type: null,
              typeLabel: "Bài đọc",
              detail: `${passages} passage · ${lesson.questions.length} câu`,
              status: override?.hidden ? "HIDDEN" : "PUBLISHED",
              updatedAt: override?.updatedAt ?? null,
            };
          })
          .sort(byTitle);
      }
      case "LISTENING": {
        const tests = await this.prisma.listeningTest.findMany({ select: { slug: true, title: true, status: true, durationMinutes: true, updatedAt: true, _count: { select: { sections: true } } } });
        return tests.map((test): Row => ({ slug: test.slug, title: test.title, type: null, typeLabel: "Bài nghe", detail: `${test._count.sections} section · ${test.durationMinutes} phút`, status: test.status, updatedAt: test.updatedAt })).sort(byTitle);
      }
      case "WRITING": {
        const tasks = await this.prisma.writingTask.findMany({ select: { slug: true, title: true, status: true, task: true, category: true, updatedAt: true } });
        return tasks.map((task): Row => ({ slug: task.slug, title: task.title, type: `task${task.task}`, typeLabel: `Task ${task.task}`, detail: task.category, status: task.status, updatedAt: task.updatedAt })).sort(byTitle);
      }
      case "SPEAKING": {
        const [topics, mocks] = await Promise.all([
          this.prisma.speakingTopic.findMany({ select: { slug: true, title: true, status: true, part: true, category: true, updatedAt: true } }),
          this.prisma.speakingMockTest.findMany({ select: { slug: true, title: true, status: true, updatedAt: true } }),
        ]);
        return [
          ...topics.map((topic): Row => ({ slug: topic.slug, title: topic.title, type: `part${topic.part}`, typeLabel: `Part ${topic.part}`, detail: topic.category, status: topic.status, updatedAt: topic.updatedAt })),
          ...mocks.map((mock): Row => ({ slug: mock.slug, title: mock.title, type: "mock", typeLabel: "Thi thử", detail: "Bài thi thử đủ 3 phần", status: mock.status, updatedAt: mock.updatedAt })),
        ].sort(byTitle);
      }
    }
  }

  /** Attempts per authored item: all time, the last 30 days, and learners with a draft in progress. Scoped to `slugs`. */
  private async attemptCounts(skill: ContentSkill, slugs: string[]) {
    const since = new Date(Date.now() - 30 * DAY_MS);
    const wanted = new Set(slugs);
    // Every lessonId a slug's attempts may carry: itself, Listening section practice, the live Speaking examiner.
    const lessonIds = slugs.flatMap((slug) => [slug, ...(skill === "SPEAKING" && slug.startsWith("spk-mock-") ? [`spk-live-${slug.slice("spk-mock-".length)}`] : [])]);
    const scope: Prisma.AttemptWhereInput = {
      skill,
      OR: [{ lessonId: { in: lessonIds } }, ...(skill === "LISTENING" ? slugs.map((slug) => ({ lessonId: { startsWith: `${slug}:section-` } })) : [])],
    };
    const [total, recent, open] = await Promise.all([
      this.prisma.attempt.groupBy({ by: ["lessonId"], where: scope, _count: { _all: true } }),
      this.prisma.attempt.groupBy({ by: ["lessonId"], where: { ...scope, startedAt: { gte: since } }, _count: { _all: true } }),
      this.prisma.attempt.groupBy({ by: ["lessonId", "userId"], where: { ...scope, status: "IN_PROGRESS" } }),
    ]);
    const sum = (rows: { lessonId: string; _count: { _all: number } }[]) => {
      const map = new Map<string, number>();
      for (const row of rows) {
        const slug = contentSlugFor(skill, row.lessonId);
        if (wanted.has(slug)) map.set(slug, (map.get(slug) ?? 0) + row._count._all);
      }
      return map;
    };
    const learners = new Map<string, Set<string>>();
    for (const row of open) {
      const slug = contentSlugFor(skill, row.lessonId);
      if (wanted.has(slug)) learners.set(slug, (learners.get(slug) ?? new Set()).add(row.userId));
    }
    return { total: sum(total), recent: sum(recent), inProgress: new Map([...learners].map(([slug, users]) => [slug, users.size])) };
  }
}

const AUDIT_ACTION = { PUBLISHED: "content.published", HIDDEN: "content.hidden", ARCHIVED: "content.archived" } as const;

function byTitle(a: Row, b: Row): number {
  return a.title.localeCompare(b.title, "vi") || a.slug.localeCompare(b.slug);
}

function toItem(skill: ContentSkill, row: Row, counts: Awaited<ReturnType<AdminContentService["attemptCounts"]>>): ContentItem {
  return {
    skill,
    id: row.slug,
    title: row.title,
    type: row.type,
    typeLabel: row.typeLabel,
    detail: row.detail,
    status: row.status,
    statusLabel: CONTENT_STATUS_LABELS[row.status],
    canArchive: CAN_ARCHIVE[skill],
    attempts: { total: counts.total.get(row.slug) ?? 0, last30Days: counts.recent.get(row.slug) ?? 0, inProgressLearners: counts.inProgress.get(row.slug) ?? 0 },
    updatedAt: row.updatedAt?.toISOString() ?? null,
  };
}

// Kept for the audit feed: a content id looks like `SKILL:slug`.
export function parseContentTarget(targetId: string): { skill: ContentSkill; slug: string } | null {
  const [skill, ...rest] = targetId.split(":");
  if (!["READING", "LISTENING", "WRITING", "SPEAKING"].includes(skill) || rest.length === 0) return null;
  return { skill: skill as ContentSkill, slug: rest.join(":") };
}

