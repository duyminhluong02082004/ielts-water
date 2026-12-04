import {
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  OnModuleDestroy,
  ServiceUnavailableException,
} from "@nestjs/common";
import { AiJobQueue } from "../../ai/ai-job-queue";
import { AiService } from "../../ai/ai.service";
import { contentVersion } from "../../common/content/content-version";
import type { InputJsonValue } from "../../generated/prisma/internal/prismaNamespace";
import { PrismaService } from "../../prisma/prisma.service";
import { NotificationsService } from "../../notifications/notifications.service";
import { countWords } from "../word-count";
import {
  MIN_WORDS_TO_ASSESS,
  WRITING_ASSESSMENT_PROMPT_VERSION,
  WRITING_ASSESSMENT_SYSTEM,
  WritingAssessmentOutputSchema,
  buildWritingAssessmentPrompt,
  promptAffectingContent,
  validateWritingAssessment,
  type WritingAssessmentResult,
  type WritingTaskContext,
} from "./writing-assessment.rules";

/** AI assessments one learner may start per rolling 24 hours — an essay is a large request on the free tier. */
export const DAILY_ASSESSMENT_LIMIT = 10;

export type WritingAssessmentStatus = "not_requested" | "pending" | "processing" | "completed" | "failed";

export type WritingAssessmentResource = {
  /** False when no AI provider is configured: the UI hides the AI section. */
  aiAvailable: boolean;
  /** Whether the essay is long enough to assess at all. */
  assessable: boolean;
  wordCount: number;
  minimumWords: number;
  status: WritingAssessmentStatus;
  result: WritingAssessmentResult | null;
};

type Row = { id: string; status: string; result: unknown };

/**
 * AI assessment of a learner's own submitted Writing essay. Nothing runs when
 * the review page opens: only an explicit request creates the assessment,
 * once per attempt (and prompt contract); afterwards it is simply read.
 */
@Injectable()
export class WritingAssessmentService implements OnModuleDestroy {
  private readonly queue: AiJobQueue;

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    private readonly notifications: NotificationsService,
  ) {
    this.queue = new AiJobQueue(
      {
        claim: (id) => this.claim(id),
        run: (id) => this.run(id),
        recordFailure: (id, failure) => this.recordFailure(id, failure),
      },
      // Free-tier models are often briefly overloaded: 4 tries over ~2 minutes.
      { name: "writing-assessment", maxAttempts: 4, baseRetryDelayMs: 15_000 },
    );
  }

  onModuleDestroy(): void {
    this.queue.stop();
  }

  async resumePending(): Promise<void> {
    if (!this.ai.isConfigured) return;
    await this.prisma.writingAssessment.updateMany({ where: { status: "PROCESSING" }, data: { status: "PENDING" } });
    const pending = await this.prisma.writingAssessment.findMany({
      where: { status: "PENDING" },
      select: { id: true },
      orderBy: { createdAt: "asc" },
    });
    for (const row of pending) this.queue.enqueue(row.id);
  }

  async get(userId: string, attemptId: string): Promise<WritingAssessmentResource> {
    const { essay, context } = await this.loadAttempt(userId, attemptId);
    const row = await this.prisma.writingAssessment.findUnique({
      where: { attemptId_promptVersion: { attemptId, promptVersion: WRITING_ASSESSMENT_PROMPT_VERSION } },
      select: { id: true, status: true, result: true },
    });
    return this.toResource(essay, context, row);
  }

  async request(userId: string, attemptId: string): Promise<WritingAssessmentResource> {
    if (!this.ai.isConfigured) {
      throw new ServiceUnavailableException({ code: "AI_NOT_CONFIGURED", message: "AI assessment is not available." });
    }
    const { essay, context, slug } = await this.loadAttempt(userId, attemptId);
    const wordCount = countWords(essay);
    if (wordCount < MIN_WORDS_TO_ASSESS) {
      throw new ConflictException({ code: "ESSAY_TOO_SHORT", message: `An essay needs at least ${MIN_WORDS_TO_ASSESS} words to be assessed.` });
    }

    const key = { attemptId_promptVersion: { attemptId, promptVersion: WRITING_ASSESSMENT_PROMPT_VERSION } };
    let row: Row | null = await this.prisma.writingAssessment.findUnique({ where: key, select: { id: true, status: true, result: true } });

    if (!row) {
      await this.assertUnderDailyLimit(userId);
      try {
        row = await this.prisma.writingAssessment.create({
          data: {
            attemptId,
            userId,
            taskSlug: slug,
            task: context.task,
            contentVersion: contentVersion(promptAffectingContent(context)),
            promptVersion: WRITING_ASSESSMENT_PROMPT_VERSION,
            wordCount,
          },
          select: { id: true, status: true, result: true },
        });
      } catch {
        // A concurrent request created it first.
        row = await this.prisma.writingAssessment.findUniqueOrThrow({ where: key, select: { id: true, status: true, result: true } });
      }
    } else if (row.status === "FAILED") {
      await this.assertUnderDailyLimit(userId);
      const reset = await this.prisma.writingAssessment.updateMany({
        where: { id: row.id, status: "FAILED" },
        data: { status: "PENDING", attempts: 0, errorCode: null, errorMessage: null },
      });
      if (reset.count) row = { ...row, status: "PENDING" };
    }

    if (row.status === "PENDING") this.queue.enqueue(row.id);
    return this.toResource(essay, context, row);
  }

  // ---- queue handlers ----

  private async claim(id: string): Promise<number | null> {
    const claimed = await this.prisma.writingAssessment.updateMany({
      where: { id, status: "PENDING" },
      data: { status: "PROCESSING", attempts: { increment: 1 }, startedAt: new Date() },
    });
    if (!claimed.count) return null;
    const row = await this.prisma.writingAssessment.findUnique({ where: { id }, select: { attempts: true } });
    return row?.attempts ?? null;
  }

  private async run(id: string): Promise<void> {
    const row = await this.prisma.writingAssessment.findUniqueOrThrow({
      where: { id },
      select: { attemptId: true, userId: true, contentVersion: true },
    });
    const { essay, context, slug } = await this.loadAttempt(row.userId, row.attemptId);
    if (contentVersion(promptAffectingContent(context)) !== row.contentVersion) {
      await this.prisma.writingAssessment.update({
        where: { id },
        data: { status: "FAILED", errorCode: "CONTENT_CHANGED", errorMessage: "The prompt changed before the assessment ran", completedAt: new Date() },
      });
      return;
    }

    const wordCount = countWords(essay);
    const generated = await this.ai.generate({
      name: "writing-assessment",
      system: WRITING_ASSESSMENT_SYSTEM,
      prompt: buildWritingAssessmentPrompt(context, essay, wordCount),
      schema: WritingAssessmentOutputSchema,
      maxOutputTokens: 16_384,
    });
    const validated = validateWritingAssessment(generated.data, context, essay, wordCount);

    await this.prisma.writingAssessment.update({
      where: { id },
      data: {
        status: "COMPLETED",
        wordCount,
        taskBand: validated.bands.task,
        coherenceBand: validated.bands.coherence,
        lexicalBand: validated.bands.lexical,
        grammarBand: validated.bands.grammar,
        estimatedBand: validated.bands.estimated,
        result: validated.result as unknown as InputJsonValue,
        provider: generated.provider,
        model: generated.model,
        errorCode: null,
        errorMessage: null,
        completedAt: new Date(),
      },
    });
    // NOTIF-02: the learner asked for this — tell them it is ready.
    await this.notifications.notify({
      userId: row.userId,
      category: "REQUESTED",
      kind: "writing.assessed",
      payload: { attemptId: row.attemptId, taskSlug: slug, taskTitle: context.title, band: validated.bands.estimated },
    });
  }

  private async recordFailure(id: string, failure: { code: string; message: string; retry: boolean }): Promise<void> {
    await this.prisma.writingAssessment.update({
      where: { id },
      data: failure.retry
        ? { status: "PENDING", errorCode: failure.code, errorMessage: failure.message }
        : { status: "FAILED", errorCode: failure.code, errorMessage: failure.message, completedAt: new Date() },
    });
  }

  // ---- loading ----

  private async loadAttempt(userId: string, attemptId: string) {
    const attempt = await this.prisma.attempt.findFirst({
      where: { id: attemptId, userId, skill: "WRITING", status: "SUBMITTED" },
      select: { lessonId: true, responses: { where: { responseType: "ESSAY" }, select: { userAnswer: true }, take: 1 } },
    });
    if (!attempt) throw new NotFoundException({ code: "ATTEMPT_NOT_FOUND", message: "Attempt not found." });

    const task = await this.prisma.writingTask.findFirst({ where: { slug: attempt.lessonId, status: { not: "DRAFT" } } });
    if (!task) throw new NotFoundException({ code: "CONTENT_NOT_FOUND", message: "This prompt is no longer available." });

    const context: WritingTaskContext = {
      task: task.task === 1 ? 1 : 2,
      category: task.category,
      variant: task.variant,
      title: task.title,
      promptText: task.promptText,
      instruction: task.instruction,
      minimumWords: task.minimumWords,
      chart: task.chart,
      requirements: task.requirements,
      keyFeatures: task.keyFeatures,
    };
    return { essay: attempt.responses[0]?.userAnswer ?? "", context, slug: task.slug };
  }

  private toResource(essay: string, context: WritingTaskContext, row: Row | null): WritingAssessmentResource {
    const wordCount = countWords(essay);
    const status = row ? (row.status.toLowerCase() as WritingAssessmentStatus) : "not_requested";
    return {
      aiAvailable: this.ai.isConfigured,
      assessable: wordCount >= MIN_WORDS_TO_ASSESS,
      wordCount,
      minimumWords: context.minimumWords,
      status,
      result: status === "completed" ? (row?.result as WritingAssessmentResult) : null,
    };
  }

  private async assertUnderDailyLimit(userId: string): Promise<void> {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const used = await this.prisma.writingAssessment.count({ where: { userId, updatedAt: { gte: since } } });
    if (used >= DAILY_ASSESSMENT_LIMIT) {
      throw new HttpException(
        { code: "AI_DAILY_LIMIT", message: `You can ask for ${DAILY_ASSESSMENT_LIMIT} AI assessments per day.` },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }
}
