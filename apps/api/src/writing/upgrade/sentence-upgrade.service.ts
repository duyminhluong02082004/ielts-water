import { ConflictException, HttpException, HttpStatus, Injectable, Logger, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { AiError } from "../../ai/ai.types";
import { AiService } from "../../ai/ai.service";
import type { InputJsonValue } from "../../generated/prisma/internal/prismaNamespace";
import { PrismaService } from "../../prisma/prisma.service";
import { WRITING_ASSESSMENT_PROMPT_VERSION } from "../assessment/writing-assessment.rules";
import {
  MIN_WORDS_TO_UPGRADE,
  SENTENCE_UPGRADE_PROMPT_VERSION,
  SENTENCE_UPGRADE_SYSTEM,
  SentenceUpgradeOutputSchema,
  buildSentenceUpgradePrompt,
  sentenceHash,
  splitEssaySentences,
  targetBandsFor,
  validateSentenceUpgrade,
  type SentenceUpgradeResult,
} from "./sentence-upgrade.rules";

/** Sentence rewrites one learner may ask for per rolling 24 hours — small requests, but on the free tier. */
export const DAILY_SENTENCE_UPGRADE_LIMIT = 30;

/** Tries for one rewrite: the free-tier model is often briefly overloaded. */
const MAX_TRIES = 3;

/** A rewrite still "processing" after this long was lost (e.g. a restart) and may be asked for again. */
const STALE_AFTER_MS = 3 * 60 * 1000;

export type SentenceUpgradeStatus = "none" | "processing" | "completed" | "failed";

export type SentenceUpgradeState = { status: SentenceUpgradeStatus; upgrade: SentenceUpgradeResult | null };

export type SentenceUpgradesResource = {
  /** False when no AI provider is configured: the UI hides the section. */
  aiAvailable: boolean;
  targetBands: [number, number];
  remainingToday: number;
  sentences: ({ index: number; paragraph: number; text: string; upgradable: boolean } & SentenceUpgradeState)[];
};

type Row = { id: string; status: string; sentenceHash: string; result: unknown; startedAt: Date | null; createdAt: Date };

const ROW_SELECT = { id: true, status: true, sentenceHash: true, result: true, startedAt: true, createdAt: true } as const;

/**
 * WRT-10 — rewrites of single sentences of the learner's own submitted essay
 * at two higher bands. Reading never calls the AI; only an explicit request
 * for one sentence does, once per sentence. The rewrite is made in the
 * background (it can take longer than an HTTP request may wait) and kept.
 */
@Injectable()
export class SentenceUpgradeService {
  private readonly logger = new Logger(SentenceUpgradeService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
  ) {}

  async list(userId: string, attemptId: string): Promise<SentenceUpgradesResource> {
    const { essay, estimatedBand } = await this.loadAttempt(userId, attemptId);
    const rows = await this.prisma.writingSentenceUpgrade.findMany({
      where: { attemptId, promptVersion: SENTENCE_UPGRADE_PROMPT_VERSION },
      select: { ...ROW_SELECT, sentenceIndex: true },
    });
    const byIndex = new Map(rows.map((row) => [row.sentenceIndex, row]));
    return {
      aiAvailable: this.ai.isConfigured,
      targetBands: targetBandsFor(estimatedBand),
      remainingToday: Math.max(0, DAILY_SENTENCE_UPGRADE_LIMIT - (await this.usedToday(userId))),
      sentences: splitEssaySentences(essay).map((sentence) => {
        const row = byIndex.get(sentence.index);
        return {
          index: sentence.index,
          paragraph: sentence.paragraph,
          text: sentence.text,
          upgradable: sentence.words >= MIN_WORDS_TO_UPGRADE,
          ...toState(row && row.sentenceHash === sentenceHash(sentence.text) ? row : null),
        };
      }),
    };
  }

  /** Asks for one sentence's rewrites: the stored ones if made, otherwise starts making them. */
  async upgrade(userId: string, attemptId: string, index: number): Promise<SentenceUpgradeState> {
    if (!this.ai.isConfigured) {
      throw new ServiceUnavailableException({ code: "AI_NOT_CONFIGURED", message: "AI is not available." });
    }
    const { essay, estimatedBand, task, promptText } = await this.loadAttempt(userId, attemptId);
    const sentences = splitEssaySentences(essay);
    const sentence = sentences[index];
    if (!sentence) throw new NotFoundException({ code: "SENTENCE_NOT_FOUND", message: "No such sentence in this essay." });
    if (sentence.words < MIN_WORDS_TO_UPGRADE) {
      throw new ConflictException({ code: "SENTENCE_TOO_SHORT", message: `A sentence needs at least ${MIN_WORDS_TO_UPGRADE} words to be upgraded.` });
    }

    const hash = sentenceHash(sentence.text);
    const key = { attemptId_sentenceIndex_promptVersion: { attemptId, sentenceIndex: index, promptVersion: SENTENCE_UPGRADE_PROMPT_VERSION } };
    const existing = await this.prisma.writingSentenceUpgrade.findUnique({ where: key, select: ROW_SELECT });
    const current = existing && existing.sentenceHash === hash ? existing : null;
    if (current?.status === "COMPLETED" || (current && isInFlight(current))) return toState(current);

    await this.assertUnderDailyLimit(userId);
    const targets = targetBandsFor(estimatedBand);
    const started = { status: "PROCESSING" as const, sentenceHash: hash, targetBands: targets, result: undefined, errorCode: null, startedAt: new Date(), completedAt: null };
    let row: Row;
    if (existing) {
      // Only one request restarts a failed or lost rewrite.
      const claimed = await this.prisma.writingSentenceUpgrade.updateMany({
        where: { id: existing.id, status: existing.status as "FAILED" | "PENDING" | "PROCESSING", startedAt: existing.startedAt },
        data: started,
      });
      row = await this.prisma.writingSentenceUpgrade.findUniqueOrThrow({ where: { id: existing.id }, select: ROW_SELECT });
      if (!claimed.count) return toState(row);
    } else {
      try {
        row = await this.prisma.writingSentenceUpgrade.create({
          data: { attemptId, userId, sentenceIndex: index, promptVersion: SENTENCE_UPGRADE_PROMPT_VERSION, ...started },
          select: ROW_SELECT,
        });
      } catch {
        // A concurrent request started it first.
        return toState(await this.prisma.writingSentenceUpgrade.findUniqueOrThrow({ where: key, select: ROW_SELECT }));
      }
    }

    const paragraph = sentences.filter((entry) => entry.paragraph === sentence.paragraph).map((entry) => entry.text).join(" ");
    void this.run(row.id, { task, promptText, paragraph, sentence: sentence.text, targets });
    return { status: "processing", upgrade: null };
  }

  private async run(id: string, input: Parameters<typeof buildSentenceUpgradePrompt>[0]): Promise<void> {
    let lastError: unknown;
    for (let attempt = 1; attempt <= MAX_TRIES; attempt += 1) {
      try {
        const generated = await this.ai.generate({
          name: "writing-sentence-upgrade",
          system: SENTENCE_UPGRADE_SYSTEM,
          prompt: buildSentenceUpgradePrompt(input),
          schema: SentenceUpgradeOutputSchema,
          maxOutputTokens: 4_096,
          temperature: 0.4,
          // One sentence needs no long deliberation: answer fast.
          lowLatency: true,
        });
        const result = validateSentenceUpgrade(generated.data, input.sentence, input.targets);
        await this.prisma.writingSentenceUpgrade.update({
          where: { id },
          data: { status: "COMPLETED", result: result as unknown as InputJsonValue, provider: generated.provider, model: generated.model, completedAt: new Date() },
        });
        return;
      } catch (error) {
        lastError = error;
        if (!(error instanceof AiError) || !error.transient || attempt === MAX_TRIES) break;
        await new Promise((resolve) => setTimeout(resolve, Math.min(error.retryAfterMs ?? 3_000 * attempt, 10_000)));
      }
    }
    const code = lastError instanceof AiError ? lastError.code : "UNEXPECTED";
    this.logger.warn(`Sentence upgrade ${id} failed (${code})`);
    await this.prisma.writingSentenceUpgrade
      .update({ where: { id }, data: { status: "FAILED", errorCode: code, completedAt: new Date() } })
      .catch(() => undefined);
  }

  private async loadAttempt(userId: string, attemptId: string) {
    const attempt = await this.prisma.attempt.findFirst({
      where: { id: attemptId, userId, skill: "WRITING", status: "SUBMITTED" },
      select: {
        lessonId: true,
        responses: { where: { responseType: "ESSAY" }, select: { userAnswer: true }, take: 1 },
        writingAssessments: {
          where: { status: "COMPLETED", promptVersion: WRITING_ASSESSMENT_PROMPT_VERSION },
          select: { estimatedBand: true },
          take: 1,
        },
      },
    });
    if (!attempt) throw new NotFoundException({ code: "ATTEMPT_NOT_FOUND", message: "Attempt not found." });
    const task = await this.prisma.writingTask.findFirst({ where: { slug: attempt.lessonId }, select: { task: true, promptText: true } });
    if (!task) throw new NotFoundException({ code: "CONTENT_NOT_FOUND", message: "This prompt is no longer available." });
    return {
      essay: attempt.responses[0]?.userAnswer ?? "",
      estimatedBand: attempt.writingAssessments[0]?.estimatedBand ?? null,
      task: (task.task === 1 ? 1 : 2) as 1 | 2,
      promptText: task.promptText,
    };
  }

  private async assertUnderDailyLimit(userId: string): Promise<void> {
    if ((await this.usedToday(userId)) >= DAILY_SENTENCE_UPGRADE_LIMIT) {
      throw new HttpException(
        { code: "AI_DAILY_LIMIT", message: `You can upgrade ${DAILY_SENTENCE_UPGRADE_LIMIT} sentences per day.` },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  /** Rewrites asked for in the last 24 hours; one that failed does not use up a turn. */
  private usedToday(userId: string): Promise<number> {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    return this.prisma.writingSentenceUpgrade.count({ where: { userId, createdAt: { gte: since }, status: { not: "FAILED" } } });
  }
}

function isInFlight(row: Row): boolean {
  return (row.status === "PROCESSING" || row.status === "PENDING") && Date.now() - (row.startedAt ?? row.createdAt).getTime() < STALE_AFTER_MS;
}

function toState(row: Row | null): SentenceUpgradeState {
  if (!row) return { status: "none", upgrade: null };
  if (row.status === "COMPLETED") return { status: "completed", upgrade: row.result as SentenceUpgradeResult };
  if (isInFlight(row)) return { status: "processing", upgrade: null };
  return { status: "failed", upgrade: null };
}
