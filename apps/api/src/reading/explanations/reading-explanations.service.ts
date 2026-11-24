import {
  BadRequestException,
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
import { canonicalizeMultiSelectAnswers, findReadingLesson, isReadingAnswerCorrect, normalizeReadingAnswer, passageFor, type ReadingLesson } from "../reading-content";
import {
  READING_EXPLANATION_PROMPT_VERSION,
  READING_EXPLANATION_SYSTEM,
  ReadingExplanationOutputSchema,
  answerAffectingContent,
  buildReadingExplanationPrompt,
  validateReadingExplanation,
  type ReadingExplanationResult,
  type ReadingQuestionContext,
} from "./reading-explanation.rules";

/** New explanations one learner may ask for per rolling 24 hours (shared free AI quota). */
export const DAILY_READING_EXPLANATION_LIMIT = 30;

export type ReadingExplanationStatus = "not_requested" | "pending" | "processing" | "completed" | "insufficient_evidence" | "failed";

export type ReadingExplanationResource = { questionId: number; status: ReadingExplanationStatus; result: ReadingExplanationResult | null };

export type ReadingExplanationsResource = { aiAvailable: boolean; items: ReadingExplanationResource[] };

/**
 * AI explanations of wrong Reading answers. The learner's attempt is the one
 * synced from their browser (RD-01), found by its client reference. The
 * server re-checks every answer against the exported answer key; the AI only
 * explains, grounded in the real passage. Shared per (question, answer,
 * content version) like Listening, and never generated on page open.
 */
@Injectable()
export class ReadingExplanationsService implements OnModuleDestroy {
  private readonly queue: AiJobQueue;

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    private readonly notifications: NotificationsService,
  ) {
    this.queue = new AiJobQueue(
      { claim: (id) => this.claim(id), run: (id) => this.run(id), recordFailure: (id, failure) => this.recordFailure(id, failure) },
      { name: "reading-explanation", maxAttempts: 4, baseRetryDelayMs: 15_000 },
    );
  }

  onModuleDestroy(): void {
    this.queue.stop();
  }

  async resumePending(): Promise<void> {
    if (!this.ai.isConfigured) return;
    await this.prisma.answerExplanation.updateMany({ where: { skill: "READING", status: "PROCESSING" }, data: { status: "PENDING" } });
    const pending = await this.prisma.answerExplanation.findMany({ where: { skill: "READING", status: "PENDING" }, select: { id: true } });
    for (const row of pending) this.queue.enqueue(row.id);
  }

  async list(userId: string, clientRef: string): Promise<ReadingExplanationsResource> {
    const { attempt, lesson } = await this.loadAttempt(userId, clientRef);
    const wrong = attempt.responses
      .map((response) => ({ response, context: this.contextFor(lesson, response.questionId) }))
      .filter((entry): entry is { response: (typeof attempt.responses)[number]; context: ReadingQuestionContext } =>
        Boolean(entry.context && !isReadingAnswerCorrect(entry.response.userAnswer, entry.context.question.correctAnswer)),
      )
      .map((entry) => ({ ...entry, version: contentVersion(answerAffectingContent(entry.context)) }));

    const rows = wrong.length
      ? await this.prisma.answerExplanation.findMany({
          where: {
            skill: "READING",
            contentSlug: lesson.slug,
            promptVersion: READING_EXPLANATION_PROMPT_VERSION,
            OR: wrong.map(({ context, response, version }) => ({
              questionNumber: context.question.id,
              answerKey: normalizeReadingAnswer(response.userAnswer),
              contentVersion: version,
            })),
          },
          select: { questionNumber: true, answerKey: true, contentVersion: true, status: true, result: true },
        })
      : [];

    return {
      aiAvailable: this.ai.isConfigured,
      items: wrong.map(({ context, response, version }) => {
        const row = rows.find(
          (candidate) =>
            candidate.questionNumber === context.question.id &&
            candidate.answerKey === normalizeReadingAnswer(response.userAnswer) &&
            candidate.contentVersion === version,
        );
        return toResource(context.question.id, row ?? null);
      }),
    };
  }

  async request(userId: string, clientRef: string, questionId: number): Promise<ReadingExplanationResource> {
    if (!this.ai.isConfigured) throw new ServiceUnavailableException({ code: "AI_NOT_CONFIGURED", message: "AI explanations are not available." });
    const { attempt, lesson } = await this.loadAttempt(userId, clientRef);
    const response = attempt.responses.find((candidate) => candidate.questionId === questionId);
    const context = this.contextFor(lesson, questionId);
    if (!response || !context) throw new BadRequestException({ code: "QUESTION_NOT_IN_ATTEMPT", message: "This question is not part of the attempt." });
    if (response.correctAnswerSnapshot && normalizeReadingAnswer(response.correctAnswerSnapshot) !== normalizeReadingAnswer(context.question.correctAnswer)) {
      throw new ConflictException({ code: "CONTENT_CHANGED", message: "The question has changed since this attempt." });
    }
    // The server's own check, not the browser's isCorrect, decides.
    if (isReadingAnswerCorrect(response.userAnswer, context.question.correctAnswer)) {
      throw new ConflictException({ code: "ANSWER_IS_CORRECT", message: "Only wrong answers get an AI explanation." });
    }

    const identity = {
      skill: "READING" as const,
      contentSlug: lesson.slug,
      questionNumber: questionId,
      answerKey: normalizeReadingAnswer(response.userAnswer),
      contentVersion: contentVersion(answerAffectingContent(context)),
      promptVersion: READING_EXPLANATION_PROMPT_VERSION,
    };
    const key = { skill_contentSlug_questionNumber_answerKey_contentVersion_promptVersion: identity };
    let row = await this.prisma.answerExplanation.findUnique({ where: key, select: { id: true, status: true, result: true } });

    if (!row) {
      await this.assertUnderDailyLimit(userId);
      try {
        row = await this.prisma.answerExplanation.create({ data: { ...identity, requestedById: userId, requestedForRef: clientRef }, select: { id: true, status: true, result: true } });
      } catch {
        row = await this.prisma.answerExplanation.findUniqueOrThrow({ where: key, select: { id: true, status: true, result: true } });
      }
    } else if (row.status === "FAILED") {
      await this.assertUnderDailyLimit(userId);
      const reset = await this.prisma.answerExplanation.updateMany({
        where: { id: row.id, status: "FAILED" },
        data: { status: "PENDING", attempts: 0, errorCode: null, errorMessage: null, requestedById: userId, requestedForRef: clientRef },
      });
      if (reset.count) row = { ...row, status: "PENDING" };
    }

    if (row.status === "PENDING") this.queue.enqueue(row.id);
    return toResource(questionId, row);
  }

  // ---- queue handlers ----

  private async claim(id: string): Promise<number | null> {
    const claimed = await this.prisma.answerExplanation.updateMany({
      where: { id, status: "PENDING" },
      data: { status: "PROCESSING", attempts: { increment: 1 }, startedAt: new Date() },
    });
    if (!claimed.count) return null;
    return (await this.prisma.answerExplanation.findUnique({ where: { id }, select: { attempts: true } }))?.attempts ?? null;
  }

  private async run(id: string): Promise<void> {
    const row = await this.prisma.answerExplanation.findUniqueOrThrow({
      where: { id },
      select: {
        contentSlug: true,
        questionNumber: true,
        answerKey: true,
        contentVersion: true,
        requestedById: true,
        requestedForRef: true,
        attempts: true,
        createdAt: true,
      },
    });
    const lesson = findReadingLesson(row.contentSlug);
    const context = lesson ? this.contextFor(lesson, row.questionNumber) : null;
    if (!context || contentVersion(answerAffectingContent(context)) !== row.contentVersion) {
      await this.prisma.answerExplanation.update({
        where: { id },
        data: { status: "FAILED", errorCode: "CONTENT_CHANGED", errorMessage: "Content changed before the explanation ran", completedAt: new Date() },
      });
      return;
    }
    const generated = await this.ai.generate({
      name: "reading-explanation",
      system: READING_EXPLANATION_SYSTEM,
      prompt: buildReadingExplanationPrompt(context, row.answerKey),
      schema: ReadingExplanationOutputSchema,
    });
    const validated = validateReadingExplanation(generated.data, context);
    await this.prisma.answerExplanation.update({
      where: { id },
      data: {
        status: validated.kind,
        result: validated.kind === "COMPLETED" ? (validated.result as unknown as InputJsonValue) : undefined,
        provider: generated.provider,
        model: generated.model,
        errorCode: null,
        errorMessage: null,
        completedAt: new Date(),
      },
    });
    if (validated.kind === "COMPLETED") await this.notifyIfSlow(row);
  }

  /**
   * NOTIF-02: an explanation that arrives in seconds is seen on the review
   * page the learner is already looking at. Only a slow one — retried, or
   * past half a minute — is worth a notification, grouped per attempt.
   */
  private async notifyIfSlow(row: { contentSlug: string; requestedById: string | null; requestedForRef: string | null; attempts: number; createdAt: Date }): Promise<void> {
    if (!row.requestedById || !row.requestedForRef) return;
    if (row.attempts <= 1 && Date.now() - row.createdAt.getTime() < 30_000) return;
    await this.notifications.notify({
      userId: row.requestedById,
      category: "REQUESTED",
      kind: "reading.explained",
      payload: { clientRef: row.requestedForRef, lessonSlug: row.contentSlug, title: findReadingLesson(row.contentSlug)?.title ?? null, count: 1 },
      groupKey: `reading.explained:${row.requestedForRef}`,
      merge: (previous) => ({ ...previous, count: (typeof previous.count === "number" ? previous.count : 1) + 1 }),
    });
  }

  private async recordFailure(id: string, failure: { code: string; message: string; retry: boolean }): Promise<void> {
    await this.prisma.answerExplanation.update({
      where: { id },
      data: failure.retry
        ? { status: "PENDING", errorCode: failure.code, errorMessage: failure.message }
        : { status: "FAILED", errorCode: failure.code, errorMessage: failure.message, completedAt: new Date() },
    });
  }

  // ---- loading ----

  private async loadAttempt(userId: string, clientRef: string) {
    const attempt = await this.prisma.attempt.findFirst({
      where: { userId, clientRef, skill: "READING", status: "SUBMITTED" },
      select: { lessonId: true, responses: { select: { questionId: true, userAnswer: true, correctAnswerSnapshot: true } } },
    });
    if (!attempt) throw new NotFoundException({ code: "ATTEMPT_NOT_FOUND", message: "Attempt not found." });
    const lesson = findReadingLesson(attempt.lessonId);
    if (!lesson) throw new NotFoundException({ code: "CONTENT_NOT_FOUND", message: "This lesson is no longer available." });
    const rows = attempt.responses.filter((response): response is { questionId: number; userAnswer: string; correctAnswerSnapshot: string | null } => response.questionId !== null);
    // "Choose N letters" groups are judged order-independently, also for attempts synced in click order.
    const judged = canonicalizeMultiSelectAnswers(lesson, new Map(rows.map((row) => [row.questionId, row.userAnswer])));
    const responses = rows.map((row) => ({ ...row, userAnswer: judged.get(row.questionId) ?? row.userAnswer }));
    return { attempt: { ...attempt, responses }, lesson };
  }

  private contextFor(lesson: ReadingLesson, questionId: number): ReadingQuestionContext | null {
    const question = lesson.questions.find((candidate) => candidate.id === questionId);
    return question ? { lessonTitle: lesson.title, question, passage: passageFor(lesson, question) } : null;
  }

  private async assertUnderDailyLimit(userId: string): Promise<void> {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const used = await this.prisma.answerExplanation.count({ where: { requestedById: userId, skill: "READING", updatedAt: { gte: since } } });
    if (used >= DAILY_READING_EXPLANATION_LIMIT) {
      throw new HttpException(
        { code: "AI_DAILY_LIMIT", message: `You can ask for ${DAILY_READING_EXPLANATION_LIMIT} AI explanations per day.` },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }
}

function toResource(questionId: number, row: { status: string; result: unknown } | null): ReadingExplanationResource {
  if (!row) return { questionId, status: "not_requested", result: null };
  const status = row.status.toLowerCase() as ReadingExplanationStatus;
  return { questionId, status, result: status === "completed" ? (row.result as ReadingExplanationResult) : null };
}
