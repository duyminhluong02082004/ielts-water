import { Injectable, NotFoundException } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/current-user";
import { ContentVisibilityService, unavailable } from "../content-visibility/content-visibility.service";
import { PrismaService } from "../prisma/prisma.service";
import { decodeCursor, resolveLimit, toPage, type Page } from "../common/http/pagination";
import { countWords } from "./word-count";
import type {
  ListWritingTasksQuery,
  WritingProgressResource,
  WritingTaskResource,
  WritingTaskSummaryResource,
} from "./writing.schema";

/**
 * Writing content — read-only, public (authored material, not a learner's
 * own data, same reasoning as Listening's content endpoints). Progress is
 * the one exception: it reads the caller's own Attempt rows.
 *
 * Flat Controller -> Service -> PrismaService, no repository layer — matches
 * every other module in this app.
 */
@Injectable()
export class WritingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly visibility: ContentVisibilityService,
  ) {}

  async listTasks(query: ListWritingTasksQuery): Promise<Page<WritingTaskSummaryResource>> {
    const limit = resolveLimit(query.limit);
    const cursor = query.cursor ? decodeCursor(query.cursor) : null;

    const rows = await this.prisma.writingTask.findMany({
      where: {
        status: "PUBLISHED",
        ...(query.task ? { task: query.task } : {}),
        ...(query.topic ? { topic: query.topic } : {}),
        ...(query.difficulty ? { difficulty: query.difficulty } : {}),
        ...(query.category ? { category: query.category } : {}),
        ...(cursor
          ? {
              OR: [
                { title: { gt: cursor.sortValue } },
                { title: cursor.sortValue, id: { gt: cursor.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ title: "asc" }, { id: "asc" }],
      take: limit + 1,
    });

    return toPage(rows.map(toSummaryResource), limit, (row) => ({ id: row.id, sortValue: row.title }));
  }

  async getTaskBySlug(slug: string, viewer: AuthenticatedUser | null = null, draftStartedAt?: Date): Promise<WritingTaskResource> {
    const row = await this.prisma.writingTask.findUnique({ where: { slug } });
    if (!row) throw notFound();
    // ADM-02: hidden content stays readable for an admin and for a learner who already has an attempt on it.
    if (row.status !== "PUBLISHED") {
      const { allowed } = await this.visibility.readAccess("WRITING", slug, viewer, draftStartedAt);
      if (!allowed) throw unavailable(row.status);
    }

    return toTaskResource(row);
  }

  async getProgress(userId: string): Promise<WritingProgressResource> {
    const where = { userId, skill: "WRITING" as const, status: "SUBMITTED" as const };

    const [attempts, task1Count, task2Count, recent] = await Promise.all([
      // Word count is never trusted from a stored score-shaped field (WRT-01
      // §6.4: an essay has no score, so score/maxScore stay unused for
      // Writing) and never trusted from the client either — it is
      // recomputed here, fresh, from the one ESSAY response's own stored
      // text, every time.
      this.prisma.attempt.findMany({
        where,
        select: { timeSpentSeconds: true, responses: { select: { userAnswer: true }, take: 1 } },
      }),
      this.prisma.attempt.count({ where: { ...where, lessonId: { startsWith: "wrt-t1-" } } }),
      this.prisma.attempt.count({ where: { ...where, lessonId: { startsWith: "wrt-t2-" } } }),
      this.prisma.attempt.findMany({
        where,
        orderBy: { submittedAt: "desc" },
        take: 10,
        select: { id: true, lessonId: true, submittedAt: true, score: true, maxScore: true },
      }),
    ]);

    const wordCounts = attempts.map((attempt) => countWords(attempt.responses[0]?.userAnswer ?? ""));
    const timeSpentValues = attempts
      .map((attempt) => attempt.timeSpentSeconds)
      .filter((value): value is number => value !== null);

    return {
      totalSubmitted: attempts.length,
      task1Completed: task1Count,
      task2Completed: task2Count,
      averageWordCount: average(wordCounts),
      averageTimeSpentSeconds: average(timeSpentValues),
      recentSubmissions: recent.map((attempt) => ({
        attemptId: attempt.id,
        lessonId: attempt.lessonId,
        submittedAt: attempt.submittedAt?.toISOString() ?? null,
        score: attempt.score,
        maxScore: attempt.maxScore,
      })),
    };
  }
}

function average(values: number[]): number | null {
  if (values.length === 0) return null;
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

function notFound(): NotFoundException {
  return new NotFoundException({
    code: "WRITING_TASK_NOT_FOUND",
    message: "No Writing task exists for the given slug.",
  });
}

type TaskRow = {
  id: string;
  slug: string;
  title: string;
  task: number;
  category: string;
  variant: string | null;
  topic: string;
  difficulty: string;
  estimatedBand: string;
  promptText: string;
  instruction: string;
  minimumWords: number;
  recommendedMinutes: number;
  chart: unknown;
  requirements: string[];
  outline: string[];
  keyIdeas: string[];
  keyFeatures: string[];
  origin: string;
  author: string;
  sourceTitle: string | null;
  sourceUrl: string | null;
  licence: string | null;
};

function toSummaryResource(row: TaskRow): WritingTaskSummaryResource {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    task: row.task,
    category: row.category,
    variant: row.variant,
    topic: row.topic,
    difficulty: row.difficulty,
    estimatedBand: row.estimatedBand,
    promptText: row.promptText,
    minimumWords: row.minimumWords,
    recommendedMinutes: row.recommendedMinutes,
  };
}

function toTaskResource(row: TaskRow): WritingTaskResource {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    task: row.task,
    category: row.category,
    variant: row.variant,
    topic: row.topic,
    difficulty: row.difficulty,
    estimatedBand: row.estimatedBand,
    promptText: row.promptText,
    instruction: row.instruction,
    minimumWords: row.minimumWords,
    recommendedMinutes: row.recommendedMinutes,
    chart: row.chart,
    requirements: row.requirements,
    outline: row.outline,
    keyIdeas: row.keyIdeas,
    keyFeatures: row.keyFeatures,
    origin: row.origin,
    author: row.author,
    sourceTitle: row.sourceTitle,
    sourceUrl: row.sourceUrl,
    licence: row.licence,
  };
}
