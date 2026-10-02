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
import type { InputJsonValue } from "../../generated/prisma/internal/prismaNamespace";
import { PrismaService } from "../../prisma/prisma.service";
import { NotificationsService } from "../../notifications/notifications.service";
import {
  MIN_SPOKEN_WORDS,
  SPEAKING_AI_PROMPT_VERSION,
  SPEAKING_AI_SYSTEM,
  SpeakingAiOutputSchema,
  buildSpeakingAiPrompt,
  speechFacts,
  validateSpeakingAi,
  type SpeakingAiResult,
  type SpokenAnswer,
} from "./speaking-ai.rules";

/** AI session assessments one learner may start per rolling 24 hours. */
export const DAILY_SPEAKING_AI_LIMIT = 10;

export type SpeakingAiStatus = "not_requested" | "pending" | "processing" | "completed" | "failed";

export type SpeakingAiAssessmentResource = {
  aiAvailable: boolean;
  /**
   * "ready": transcripts exist and the session can be assessed.
   * "waiting": pronunciation (which produces the transcripts) is still running.
   * "no_speech": no transcript, or too little speech to assess.
   */
  readiness: "ready" | "waiting" | "no_speech";
  status: SpeakingAiStatus;
  result: SpeakingAiResult | null;
};

const keyFor = (attemptId: string) => `${attemptId}:${SPEAKING_AI_PROMPT_VERSION}`;

/**
 * AI assessment of a submitted Speaking session from the learner's own
 * transcripts. Stored as a SpeakingAssessment row with assessor AI — the
 * table the self-review already uses — so the Speaking module keeps one
 * assessment model. Opening the review never calls the AI.
 */
@Injectable()
export class SpeakingAiAssessmentService implements OnModuleDestroy {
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
      { name: "speaking-ai", maxAttempts: 4, baseRetryDelayMs: 15_000 },
    );
  }

  onModuleDestroy(): void {
    this.queue.stop();
  }

  async resumePending(): Promise<void> {
    if (!this.ai.isConfigured) return;
    await this.prisma.speakingAssessment.updateMany({ where: { assessor: "AI", status: "PROCESSING" }, data: { status: "PENDING" } });
    const pending = await this.prisma.speakingAssessment.findMany({
      where: { assessor: "AI", status: "PENDING" },
      select: { id: true },
      orderBy: { createdAt: "asc" },
    });
    for (const row of pending) this.queue.enqueue(row.id);
  }

  async get(userId: string, attemptId: string): Promise<SpeakingAiAssessmentResource> {
    const answers = await this.loadAnswers(userId, attemptId);
    const row = await this.prisma.speakingAssessment.findUnique({ where: { aiKey: keyFor(attemptId) }, select: { status: true, feedback: true } });
    return this.toResource(answers, row);
  }

  async request(userId: string, attemptId: string): Promise<SpeakingAiAssessmentResource> {
    if (!this.ai.isConfigured) {
      throw new ServiceUnavailableException({ code: "AI_NOT_CONFIGURED", message: "AI assessment is not available." });
    }
    const answers = await this.loadAnswers(userId, attemptId);
    const readiness = readinessOf(answers);
    if (readiness === "waiting") {
      throw new ConflictException({ code: "TRANSCRIPTS_PENDING", message: "Transcripts are still being prepared." });
    }
    if (readiness === "no_speech") {
      throw new ConflictException({ code: "NOT_ENOUGH_SPEECH", message: "There is not enough recorded speech to assess." });
    }

    const aiKey = keyFor(attemptId);
    let row = await this.prisma.speakingAssessment.findUnique({ where: { aiKey }, select: { id: true, status: true, feedback: true } });
    if (!row) {
      await this.assertUnderDailyLimit(userId);
      try {
        row = await this.prisma.speakingAssessment.create({
          data: { userId, attemptId, assessor: "AI", aiKey, status: "PENDING" },
          select: { id: true, status: true, feedback: true },
        });
      } catch {
        row = await this.prisma.speakingAssessment.findUniqueOrThrow({ where: { aiKey }, select: { id: true, status: true, feedback: true } });
      }
    } else if (row.status === "FAILED") {
      await this.assertUnderDailyLimit(userId);
      const reset = await this.prisma.speakingAssessment.updateMany({
        where: { id: row.id, status: "FAILED" },
        data: { status: "PENDING", attempts: 0, errorCode: null, errorMessage: null },
      });
      if (reset.count) row = { ...row, status: "PENDING" };
    }

    if (row.status === "PENDING") this.queue.enqueue(row.id);
    return this.toResource(answers, row);
  }

  // ---- queue handlers ----

  private async claim(id: string): Promise<number | null> {
    const claimed = await this.prisma.speakingAssessment.updateMany({
      where: { id, status: "PENDING" },
      data: { status: "PROCESSING", attempts: { increment: 1 }, startedAt: new Date() },
    });
    if (!claimed.count) return null;
    const row = await this.prisma.speakingAssessment.findUnique({ where: { id }, select: { attempts: true } });
    return row?.attempts ?? null;
  }

  private async run(id: string): Promise<void> {
    const row = await this.prisma.speakingAssessment.findUniqueOrThrow({ where: { id }, select: { userId: true, attemptId: true } });
    const answers = (await this.loadAnswers(row.userId, row.attemptId)).filter((answer): answer is SpokenAnswer => answer !== "pending" && answer !== null);
    const generated = await this.ai.generate({
      name: "speaking-ai",
      system: SPEAKING_AI_SYSTEM,
      prompt: buildSpeakingAiPrompt(answers),
      schema: SpeakingAiOutputSchema,
      maxOutputTokens: 16_384,
    });
    const result = validateSpeakingAi(generated.data, answers);

    await this.prisma.speakingAssessment.update({
      where: { id },
      data: {
        status: "COMPLETED",
        fluencyCoherence: result.criteria.fluencyCoherence.band,
        lexicalResource: result.criteria.lexicalResource.band,
        grammaticalRange: result.criteria.grammaticalRange.band,
        // Never banded: see speaking-ai.rules.ts.
        pronunciation: null,
        overallBand: null,
        feedback: result as unknown as InputJsonValue,
        provider: generated.provider,
        modelVersion: generated.model,
        errorCode: null,
        errorMessage: null,
        completedAt: new Date(),
      },
    });
    await this.notifications.notify({
      userId: row.userId,
      category: "REQUESTED",
      kind: "speaking.assessed",
      payload: { attemptId: row.attemptId, title: await this.sessionTitle(row.attemptId) },
    });
  }

  /** "Hometown" / "Mock test 1" — the session's content title, for the notification. */
  private async sessionTitle(attemptId: string): Promise<string | null> {
    const attempt = await this.prisma.attempt.findUnique({ where: { id: attemptId }, select: { lessonId: true } });
    if (!attempt) return null;
    const slug = attempt.lessonId.replace(/^spk-live-/, "spk-mock-");
    const [topic, mock] = await Promise.all([
      this.prisma.speakingTopic.findUnique({ where: { slug }, select: { title: true } }),
      this.prisma.speakingMockTest.findUnique({ where: { slug }, select: { title: true } }),
    ]);
    return topic?.title ?? mock?.title ?? null;
  }

  private async recordFailure(id: string, failure: { code: string; message: string; retry: boolean }): Promise<void> {
    await this.prisma.speakingAssessment.update({
      where: { id },
      data: failure.retry
        ? { status: "PENDING", errorCode: failure.code, errorMessage: failure.message }
        : { status: "FAILED", errorCode: failure.code, errorMessage: failure.message, completedAt: new Date() },
    });
  }

  // ---- loading ----

  /** One entry per recording: a spoken answer, "pending" while its transcript is being made, or null with no transcript. */
  private async loadAnswers(userId: string, attemptId: string): Promise<(SpokenAnswer | "pending" | null)[]> {
    const attempt = await this.prisma.attempt.findFirst({
      where: { id: attemptId, userId, skill: "SPEAKING", status: "SUBMITTED" },
      select: {
        speakingRecordings: {
          orderBy: { startedAt: "asc" },
          select: {
            questionKey: true,
            durationMs: true,
            pronunciation: {
              select: {
                status: true,
                transcript: true,
                accuracyScore: true,
                fluencyScore: true,
                prosodyScore: true,
                words: { orderBy: { order: "asc" }, select: { display: true, status: true, startTime: true, endTime: true } },
              },
            },
          },
        },
      },
    });
    if (!attempt) throw new NotFoundException({ code: "ATTEMPT_NOT_FOUND", message: "Attempt not found." });

    const keys = attempt.speakingRecordings.map((recording) => recording.questionKey);
    const [scripted, followUps] = await Promise.all([
      this.prisma.speakingQuestion.findMany({
        where: { key: { in: keys } },
        select: { key: true, part: true, questionText: true, cueCardPoints: true },
      }),
      // AI-05: answers to the AI examiner's follow-ups are assessed too.
      this.prisma.speakingExaminerTurn.findMany({
        where: { attemptId, key: { in: keys } },
        select: { key: true, part: true, questionText: true },
      }),
    ]);
    const questions = [...scripted, ...followUps.map((turn) => ({ ...turn, cueCardPoints: [] as string[] }))];

    return attempt.speakingRecordings.map((recording) => {
      const pronunciation = recording.pronunciation;
      if (!pronunciation) return null;
      if (pronunciation.status === "PENDING" || pronunciation.status === "PROCESSING") return "pending";
      const question = questions.find((candidate) => candidate.key === recording.questionKey);
      if (pronunciation.status !== "COMPLETED" || !pronunciation.transcript?.trim() || !question) return null;
      return {
        questionKey: recording.questionKey,
        part: question.part,
        questionText: question.questionText,
        cueCardPoints: question.cueCardPoints,
        transcript: pronunciation.transcript.trim(),
        durationSeconds: recording.durationMs / 1000,
        words: pronunciation.words.map((word) => ({ word: word.display, status: word.status, startTime: word.startTime, endTime: word.endTime })),
        accuracyScore: pronunciation.accuracyScore,
        fluencyScore: pronunciation.fluencyScore,
        prosodyScore: pronunciation.prosodyScore,
      };
    });
  }

  private toResource(answers: (SpokenAnswer | "pending" | null)[], row: { status: string | null; feedback: unknown } | null): SpeakingAiAssessmentResource {
    const status = row?.status ? (row.status.toLowerCase() as SpeakingAiStatus) : "not_requested";
    return {
      aiAvailable: this.ai.isConfigured,
      readiness: readinessOf(answers),
      status,
      result: status === "completed" ? (row?.feedback as SpeakingAiResult) : null,
    };
  }

  private async assertUnderDailyLimit(userId: string): Promise<void> {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const used = await this.prisma.speakingAssessment.count({ where: { userId, assessor: "AI", updatedAt: { gte: since } } });
    if (used >= DAILY_SPEAKING_AI_LIMIT) {
      throw new HttpException(
        { code: "AI_DAILY_LIMIT", message: `You can ask for ${DAILY_SPEAKING_AI_LIMIT} AI Speaking assessments per day.` },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }
}

function readinessOf(answers: (SpokenAnswer | "pending" | null)[]): SpeakingAiAssessmentResource["readiness"] {
  if (answers.some((answer) => answer === "pending")) return "waiting";
  const spoken = answers.filter((answer): answer is SpokenAnswer => answer !== null && answer !== "pending");
  const words = spoken.reduce((sum, answer) => sum + speechFacts(answer).wordCount, 0);
  return words >= MIN_SPOKEN_WORDS ? "ready" : "no_speech";
}
