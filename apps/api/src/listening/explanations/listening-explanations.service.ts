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
import {
  LISTENING_EXPLANATION_PROMPT_VERSION,
  LISTENING_EXPLANATION_SYSTEM,
  ListeningExplanationOutputSchema,
  answerAffectingContent,
  buildListeningExplanationPrompt,
  isListeningAnswerCorrect,
  normalizeListeningAnswer,
  validateListeningExplanation,
  type ListeningExplanationResult,
  type ListeningQuestionContext,
} from "./listening-explanation.rules";

/** New explanations one learner may ask for per rolling 24 hours — protects the free AI quota. */
export const DAILY_EXPLANATION_LIMIT = 30;

export type ListeningExplanationStatus =
  | "not_requested"
  | "pending"
  | "processing"
  | "completed"
  | "insufficient_evidence"
  | "failed";

export type ListeningExplanationResource = {
  questionNumber: number;
  status: ListeningExplanationStatus;
  result: ListeningExplanationResult | null;
};

export type ListeningExplanationsResource = {
  /** False when no AI provider is configured: the UI hides the AI button. */
  aiAvailable: boolean;
  /** One entry per wrong or blank answer in the attempt. */
  items: ListeningExplanationResource[];
};

type TestContent = {
  title: string;
  sections: {
    sectionNumber: number;
    transcript: ListeningQuestionContext["transcript"];
    questions: {
      questionNumber: number;
      questionType: string;
      questionText: string;
      payload: unknown;
      correctAnswer: string;
      acceptedAnswers: string[];
      explanation: string;
    }[];
  }[];
};

const SECTION_LESSON = /^(.+):section-(\d+)$/;

/**
 * AI explanations of wrong Listening answers. The attempt's stored result
 * decides what is wrong; the stored answer key decides what is right; the
 * section's real transcript is the only evidence. Opening a result never
 * calls the AI — only an explicit request does, once per (question, answer,
 * content version), shared by every learner who gave that answer.
 */
@Injectable()
export class ListeningExplanationsService implements OnModuleDestroy {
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
      // Free-tier Gemini is often briefly overloaded (503) or out of per-minute
      // quota (429): 4 tries over ~2 minutes before giving up.
      { name: "listening-explanation", maxAttempts: 4, baseRetryDelayMs: 15_000 },
    );
  }

  onModuleDestroy(): void {
    this.queue.stop();
  }

  /** Called from main.ts after the server starts, like PronunciationJobsService.resumePending. */
  async resumePending(): Promise<void> {
    if (!this.ai.isConfigured) return;
    await this.prisma.answerExplanation.updateMany({
      where: { skill: "LISTENING", status: "PROCESSING" },
      data: { status: "PENDING" },
    });
    const pending = await this.prisma.answerExplanation.findMany({
      where: { skill: "LISTENING", status: "PENDING" },
      select: { id: true },
      orderBy: { createdAt: "asc" },
    });
    for (const row of pending) this.queue.enqueue(row.id);
  }

  async list(userId: string, attemptId: string): Promise<ListeningExplanationsResource> {
    const { attempt, slug, content } = await this.loadAttempt(userId, attemptId);
    const wrong = attempt.responses.filter((response) => response.isCorrect === false && response.questionNumber !== null);

    const keys = wrong
      .map((response) => {
        const context = this.contextFor(content, response.questionNumber as number);
        return context ? { response, context, version: contentVersion(answerAffectingContent(context)) } : null;
      })
      .filter((entry) => entry !== null);

    const rows = keys.length
      ? await this.prisma.answerExplanation.findMany({
          where: {
            skill: "LISTENING",
            contentSlug: slug,
            promptVersion: LISTENING_EXPLANATION_PROMPT_VERSION,
            OR: keys.map(({ response, version }) => ({
              questionNumber: response.questionNumber as number,
              answerKey: normalizeListeningAnswer(response.userAnswer),
              contentVersion: version,
            })),
          },
          select: { questionNumber: true, answerKey: true, contentVersion: true, status: true, result: true },
        })
      : [];

    return {
      aiAvailable: this.ai.isConfigured,
      items: keys.map(({ response, version }) => {
        const row = rows.find(
          (candidate) =>
            candidate.questionNumber === response.questionNumber &&
            candidate.answerKey === normalizeListeningAnswer(response.userAnswer) &&
            candidate.contentVersion === version,
        );
        return toResource(response.questionNumber as number, row ?? null);
      }),
    };
  }

  async request(userId: string, attemptId: string, questionNumber: number): Promise<ListeningExplanationResource> {
    if (!this.ai.isConfigured) {
      throw new ServiceUnavailableException({ code: "AI_NOT_CONFIGURED", message: "AI explanations are not available." });
    }

    const { attempt, slug, content } = await this.loadAttempt(userId, attemptId);
    const response = attempt.responses.find((candidate) => candidate.questionNumber === questionNumber);
    const context = this.contextFor(content, questionNumber);
    if (!response || !context) {
      throw new BadRequestException({ code: "QUESTION_NOT_IN_ATTEMPT", message: "This question is not part of the attempt." });
    }
    // The answer key has changed since this attempt was marked: explaining the
    // old result against new content would be wrong.
    if (response.correctAnswerSnapshot && normalizeListeningAnswer(response.correctAnswerSnapshot) !== normalizeListeningAnswer(context.correctAnswer)) {
      throw new ConflictException({ code: "CONTENT_CHANGED", message: "The question has changed since this attempt." });
    }
    if (response.isCorrect !== false || isListeningAnswerCorrect(response.userAnswer, context)) {
      throw new ConflictException({ code: "ANSWER_IS_CORRECT", message: "Only wrong answers get an AI explanation." });
    }

    const identity = {
      skill: "LISTENING" as const,
      contentSlug: slug,
      questionNumber,
      answerKey: normalizeListeningAnswer(response.userAnswer),
      contentVersion: contentVersion(answerAffectingContent(context)),
      promptVersion: LISTENING_EXPLANATION_PROMPT_VERSION,
    };

    let row = await this.prisma.answerExplanation.findUnique({
      where: { skill_contentSlug_questionNumber_answerKey_contentVersion_promptVersion: identity },
      select: { id: true, status: true, result: true },
    });

    if (!row) {
      await this.assertUnderDailyLimit(userId);
      try {
        row = await this.prisma.answerExplanation.create({
          data: { ...identity, requestedById: userId, requestedForRef: attemptId },
          select: { id: true, status: true, result: true },
        });
      } catch {
        // A concurrent request created it first — use that one.
        row = await this.prisma.answerExplanation.findUniqueOrThrow({
          where: { skill_contentSlug_questionNumber_answerKey_contentVersion_promptVersion: identity },
          select: { id: true, status: true, result: true },
        });
      }
    } else if (row.status === "FAILED") {
      // An explicit retry of a failed explanation (not of a completed one).
      await this.assertUnderDailyLimit(userId);
      const reset = await this.prisma.answerExplanation.updateMany({
        where: { id: row.id, status: "FAILED" },
        data: { status: "PENDING", attempts: 0, errorCode: null, errorMessage: null, requestedById: userId, requestedForRef: attemptId },
      });
      if (reset.count) row = { ...row, status: "PENDING" };
    }

    if (row.status === "PENDING") this.queue.enqueue(row.id);
    return toResource(questionNumber, row);
  }

  // ---- queue handlers ----

  private async claim(id: string): Promise<number | null> {
    const claimed = await this.prisma.answerExplanation.updateMany({
      where: { id, status: "PENDING" },
      data: { status: "PROCESSING", attempts: { increment: 1 }, startedAt: new Date() },
    });
    if (!claimed.count) return null;
    const row = await this.prisma.answerExplanation.findUnique({ where: { id }, select: { attempts: true } });
    return row?.attempts ?? null;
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
    const content = await this.loadContent(row.contentSlug);
    const context = content ? this.contextFor(content, row.questionNumber) : null;
    if (!context || contentVersion(answerAffectingContent(context)) !== row.contentVersion) {
      await this.prisma.answerExplanation.update({
        where: { id },
        data: { status: "FAILED", errorCode: "CONTENT_CHANGED", errorMessage: "Content changed before the explanation ran", completedAt: new Date() },
      });
      return;
    }

    const generated = await this.ai.generate({
      name: "listening-explanation",
      system: LISTENING_EXPLANATION_SYSTEM,
      prompt: buildListeningExplanationPrompt(context, row.answerKey),
      schema: ListeningExplanationOutputSchema,
    });
    const validated = validateListeningExplanation(generated.data, context, row.answerKey);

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
    const title = (await this.prisma.listeningTest.findUnique({ where: { slug: row.contentSlug }, select: { title: true } }))?.title ?? null;
    await this.notifications.notify({
      userId: row.requestedById,
      category: "REQUESTED",
      kind: "listening.explained",
      payload: { attemptId: row.requestedForRef, testSlug: row.contentSlug, title, count: 1 },
      groupKey: `listening.explained:${row.requestedForRef}`,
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

  private async loadAttempt(userId: string, attemptId: string) {
    const attempt = await this.prisma.attempt.findFirst({
      where: { id: attemptId, userId, skill: "LISTENING", status: "SUBMITTED" },
      select: {
        lessonId: true,
        responses: { select: { questionNumber: true, userAnswer: true, isCorrect: true, correctAnswerSnapshot: true } },
      },
    });
    if (!attempt) throw new NotFoundException({ code: "ATTEMPT_NOT_FOUND", message: "Attempt not found." });

    const match = SECTION_LESSON.exec(attempt.lessonId);
    const slug = match ? match[1] : attempt.lessonId;
    const content = await this.loadContent(slug);
    if (!content) throw new NotFoundException({ code: "CONTENT_NOT_FOUND", message: "This test is no longer available." });

    // A single-section practice run only covers that section's questions.
    const scoped = match ? { ...content, sections: content.sections.filter((section) => section.sectionNumber === Number(match[2])) } : content;
    return { attempt, slug, content: scoped };
  }

  private async loadContent(slug: string): Promise<TestContent | null> {
    const test = await this.prisma.listeningTest.findFirst({
      where: { slug, status: { not: "DRAFT" } },
      select: {
        title: true,
        sections: {
          orderBy: { sectionNumber: "asc" },
          select: {
            sectionNumber: true,
            transcript: { orderBy: { order: "asc" }, select: { order: true, speaker: true, text: true, startTime: true, endTime: true } },
            questions: {
              select: {
                questionNumber: true,
                questionType: true,
                questionText: true,
                payload: true,
                correctAnswer: true,
                acceptedAnswers: true,
                explanation: true,
              },
            },
          },
        },
      },
    });
    return test;
  }

  private contextFor(content: TestContent, questionNumber: number): ListeningQuestionContext | null {
    for (const section of content.sections) {
      const question = section.questions.find((candidate) => candidate.questionNumber === questionNumber);
      if (question) {
        return {
          testTitle: content.title,
          sectionNumber: section.sectionNumber,
          questionNumber,
          questionType: question.questionType,
          questionText: question.questionText,
          payload: question.payload,
          correctAnswer: question.correctAnswer,
          acceptedAnswers: question.acceptedAnswers,
          authoredExplanation: question.explanation,
          transcript: section.transcript,
        };
      }
    }
    return null;
  }

  private async assertUnderDailyLimit(userId: string): Promise<void> {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const used = await this.prisma.answerExplanation.count({
      where: { requestedById: userId, updatedAt: { gte: since } },
    });
    if (used >= DAILY_EXPLANATION_LIMIT) {
      throw new HttpException(
        { code: "AI_DAILY_LIMIT", message: `You can ask for ${DAILY_EXPLANATION_LIMIT} AI explanations per day.` },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }
}

function toResource(
  questionNumber: number,
  row: { status: string; result: unknown } | null,
): ListeningExplanationResource {
  if (!row) return { questionNumber, status: "not_requested", result: null };
  const status = row.status.toLowerCase() as ListeningExplanationStatus;
  return { questionNumber, status, result: status === "completed" ? (row.result as ListeningExplanationResult) : null };
}
