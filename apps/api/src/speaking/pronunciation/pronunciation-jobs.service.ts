import { Inject, Injectable, Logger, OnModuleDestroy } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import type { InputJsonValue } from "../../generated/prisma/internal/prismaNamespace";
import { STORAGE_SERVICE, type StorageService } from "../../storage/storage.service";
import { transcodeToPcm } from "./audio-transcoder";
import { wordFeedback, wordStatus } from "./pronunciation-scoring";
import {
  PRONUNCIATION_ASSESSMENT_SERVICE,
  PronunciationAssessmentError,
  type PronunciationAssessmentService,
} from "./pronunciation.types";

const MAX_ATTEMPTS = 3;
const RETRY_DELAY_MS = 5_000;

/**
 * Runs assessments one at a time, in this process. There is no job queue in
 * this app and one API instance, so an in-memory queue backed by the
 * database status is enough: the row, not the queue, is the source of truth,
 * so a restart loses nothing — resumePending() picks the work up again.
 *
 * One at a time on purpose: the free Azure tier limits concurrent requests,
 * and recordings are short.
 */
@Injectable()
export class PronunciationJobsService implements OnModuleDestroy {
  private readonly logger = new Logger(PronunciationJobsService.name);
  private readonly queue: string[] = [];
  private running = false;
  private stopped = false;
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();

  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    @Inject(PRONUNCIATION_ASSESSMENT_SERVICE) private readonly assessor: PronunciationAssessmentService | null,
  ) {}

  get enabled(): boolean {
    return this.assessor !== null && this.storage.isConfigured;
  }

  enqueue(assessmentId: string): void {
    if (!this.enabled || this.stopped) return;
    if (!this.queue.includes(assessmentId)) this.queue.push(assessmentId);
    void this.drain();
  }

  /**
   * Called once from main.ts after the HTTP server starts — not from a
   * lifecycle hook, so the seed scripts (which also boot AppModule) never
   * start processing. Anything left PROCESSING by a crash goes back to PENDING.
   */
  async resumePending(): Promise<void> {
    if (!this.enabled) return;
    await this.prisma.pronunciationAssessment.updateMany({
      where: { status: "PROCESSING" },
      data: { status: "PENDING" },
    });
    const pending = await this.prisma.pronunciationAssessment.findMany({
      where: { status: "PENDING" },
      select: { id: true },
      orderBy: { createdAt: "asc" },
    });
    for (const row of pending) this.enqueue(row.id);
    if (pending.length) this.logger.log(`Resumed ${pending.length} pending pronunciation assessment(s)`);
  }

  onModuleDestroy(): void {
    this.stopped = true;
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
  }

  private async drain(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      while (this.queue.length && !this.stopped) {
        const id = this.queue.shift() as string;
        await this.process(id).catch((error: unknown) =>
          this.logger.error(`Pronunciation job ${id} crashed: ${error instanceof Error ? error.message : error}`),
        );
      }
    } finally {
      this.running = false;
    }
  }

  private async process(assessmentId: string): Promise<void> {
    // Claim atomically, so the same row is never worked on twice.
    const claimed = await this.prisma.pronunciationAssessment.updateMany({
      where: { id: assessmentId, status: "PENDING" },
      data: { status: "PROCESSING", attempts: { increment: 1 }, startedAt: new Date(), errorCode: null, errorMessage: null },
    });
    if (claimed.count === 0) return;

    const row = await this.prisma.pronunciationAssessment.findUnique({
      where: { id: assessmentId },
      select: { attempts: true, recording: { select: { storageKey: true } } },
    });
    // Re-recording deletes the old recording, and its assessment with it.
    if (!row) return;

    try {
      const bytes = await this.storage.get(row.recording.storageKey);
      const pcm = await transcodeToPcm(bytes);
      const result = await (this.assessor as PronunciationAssessmentService).assess(pcm);

      await this.prisma.$transaction([
        this.prisma.pronunciationWordResult.deleteMany({ where: { assessmentId } }),
        this.prisma.pronunciationWordResult.createMany({
          data: result.words.map((word, order) => {
            const status = wordStatus(word.score, word.errorType);
            return {
              assessmentId,
              order,
              word: word.word,
              display: word.display,
              pronunciationScore: word.score,
              status,
              errorType: word.errorType,
              feedback: wordFeedback(status, word.phonemes),
              startTime: word.startTime,
              endTime: word.endTime,
              phonemes: word.phonemes.length ? (word.phonemes as unknown as InputJsonValue) : undefined,
            };
          }),
        }),
        this.prisma.pronunciationAssessment.update({
          where: { id: assessmentId },
          data: {
            status: "COMPLETED",
            transcript: result.transcript,
            overallScore: result.overallScore,
            accuracyScore: result.accuracyScore,
            fluencyScore: result.fluencyScore,
            prosodyScore: result.prosodyScore,
            provider: result.provider,
            language: result.language,
            modelVersion: result.modelVersion,
            completedAt: new Date(),
          },
        }),
      ]);
    } catch (error: unknown) {
      await this.fail(assessmentId, row.attempts, error);
    }
  }

  private async fail(assessmentId: string, attempts: number, error: unknown): Promise<void> {
    const known = error instanceof PronunciationAssessmentError ? error : null;
    const code = known?.code ?? "PROVIDER_ERROR";
    const message = (error instanceof Error ? error.message : String(error)).slice(0, 500);
    const retry = (known ? known.transient : true) && attempts < MAX_ATTEMPTS;

    try {
      await this.prisma.pronunciationAssessment.update({
        where: { id: assessmentId },
        data: retry
          ? { status: "PENDING", errorCode: code, errorMessage: message }
          : { status: "FAILED", errorCode: code, errorMessage: message, completedAt: new Date() },
      });
    } catch {
      // The recording (and this row) was deleted meanwhile — nothing to record.
      return;
    }

    this.logger.warn(`Pronunciation ${assessmentId} ${retry ? "will retry" : "failed"} (${code}): ${message}`);
    if (retry) {
      const timer = setTimeout(() => {
        this.timers.delete(timer);
        this.enqueue(assessmentId);
      }, RETRY_DELAY_MS * attempts);
      this.timers.add(timer);
    }
  }
}
