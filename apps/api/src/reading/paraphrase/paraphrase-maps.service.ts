import { HttpException, HttpStatus, Injectable, Logger, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { AiError } from "../../ai/ai.types";
import { AiService } from "../../ai/ai.service";
import { contentVersion } from "../../common/content/content-version";
import type { InputJsonValue } from "../../generated/prisma/internal/prismaNamespace";
import { PrismaService } from "../../prisma/prisma.service";
import { answerAffectingContent, type ReadingQuestionContext } from "../explanations/reading-explanation.rules";
import { findReadingLesson, passageFor } from "../reading-content";
import {
  PARAPHRASE_MAP_PROMPT_VERSION,
  PARAPHRASE_MAP_SYSTEM,
  ParaphraseMapOutputSchema,
  buildParaphraseMapPrompt,
  validateParaphraseMap,
  type ParaphraseMapResult,
} from "./paraphrase-map.rules";

/** Maps one learner may start per rolling 24 hours. A map made once serves everyone, so this rarely binds. */
export const DAILY_PARAPHRASE_MAP_LIMIT = 40;

const MAX_TRIES = 3;
/** A map still "processing" after this long was lost (e.g. a restart) and may be asked for again. */
const STALE_AFTER_MS = 3 * 60 * 1000;

export type ParaphraseMapStatus = "none" | "processing" | "completed" | "failed";
export type ParaphraseMapState = { questionId: number; status: ParaphraseMapStatus; map: ParaphraseMapResult | null };
export type ParaphraseMapsResource = { aiAvailable: boolean; items: ParaphraseMapState[] };

type Row = { id: string; questionId: number; status: string; result: unknown; startedAt: Date | null; createdAt: Date };
const ROW_SELECT = { id: true, questionId: true, status: true, result: true, startedAt: true, createdAt: true } as const;

/**
 * RD-23 — paraphrase maps of Reading questions. Content-level and shared: a
 * map is made once per question (and content version) by whoever asks first,
 * in the background, and every learner reads it afterwards. Reading never
 * calls the AI.
 */
@Injectable()
export class ParaphraseMapsService {
  private readonly logger = new Logger(ParaphraseMapsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
  ) {}

  /** The maps that exist for a lesson's questions, at their current content version. */
  async list(slug: string): Promise<ParaphraseMapsResource> {
    const lesson = findReadingLesson(slug);
    if (!lesson) throw new NotFoundException({ code: "LESSON_NOT_FOUND", message: "Lesson not found." });
    const versions = new Map(lesson.questions.map((question) => [question.id, versionOf(this.context(slug, question.id))]));
    const rows = await this.prisma.readingParaphraseMap.findMany({
      where: { contentSlug: slug, promptVersion: PARAPHRASE_MAP_PROMPT_VERSION, contentVersion: { in: [...new Set(versions.values())] } },
      select: { ...ROW_SELECT, contentVersion: true },
    });
    const current = rows.filter((row) => versions.get(row.questionId) === row.contentVersion);
    return { aiAvailable: this.ai.isConfigured, items: current.map(toState).filter((item) => item.status !== "none") };
  }

  /** The map for one question: the stored one if made, otherwise starts making it. */
  async request(userId: string, slug: string, questionId: number): Promise<ParaphraseMapState> {
    if (!this.ai.isConfigured) throw new ServiceUnavailableException({ code: "AI_NOT_CONFIGURED", message: "AI is not available." });
    const started = await this.start(slug, questionId, userId);
    if (started.kind === "existing") return started.state;
    void this.run(started.id, started.context);
    return { questionId, status: "processing", map: null };
  }

  /**
   * RD-24 — makes one question's map now, waiting for it, for the batch
   * script that prepares every lesson ahead of learners. Skips a question
   * whose map already exists or is being made; no learner's daily limit applies.
   */
  async pregenerate(slug: string, questionId: number): Promise<"existing" | "made" | "failed"> {
    if (!this.ai.isConfigured) throw new Error("No AI provider is configured");
    const started = await this.start(slug, questionId, null);
    if (started.kind === "existing") return "existing";
    await this.run(started.id, started.context);
    const row = await this.prisma.readingParaphraseMap.findUniqueOrThrow({ where: { id: started.id }, select: { status: true } });
    return row.status === "COMPLETED" ? "made" : "failed";
  }

  /** Claims the right to make a question's map: a new row, or a failed/lost one restarted. */
  private async start(
    slug: string,
    questionId: number,
    requestedById: string | null,
  ): Promise<{ kind: "existing"; state: ParaphraseMapState } | { kind: "started"; id: string; context: ReadingQuestionContext }> {
    const context = this.context(slug, questionId);
    const version = versionOf(context);
    const key = {
      contentSlug_questionId_contentVersion_promptVersion: { contentSlug: slug, questionId, contentVersion: version, promptVersion: PARAPHRASE_MAP_PROMPT_VERSION },
    };
    const existing = await this.prisma.readingParaphraseMap.findUnique({ where: key, select: ROW_SELECT });
    if (existing && (existing.status === "COMPLETED" || isInFlight(existing))) return { kind: "existing", state: toState(existing) };

    if (requestedById) await this.assertUnderDailyLimit(requestedById);
    const started = { status: "PROCESSING" as const, errorCode: null, requestedById, startedAt: new Date(), completedAt: null };
    if (existing) {
      const claimed = await this.prisma.readingParaphraseMap.updateMany({
        where: { id: existing.id, status: existing.status as "FAILED" | "PENDING" | "PROCESSING", startedAt: existing.startedAt },
        data: started,
      });
      if (!claimed.count) {
        const row = await this.prisma.readingParaphraseMap.findUniqueOrThrow({ where: { id: existing.id }, select: ROW_SELECT });
        return { kind: "existing", state: toState(row) };
      }
      return { kind: "started", id: existing.id, context };
    }
    try {
      const row = await this.prisma.readingParaphraseMap.create({
        data: { contentSlug: slug, questionId, contentVersion: version, promptVersion: PARAPHRASE_MAP_PROMPT_VERSION, ...started },
        select: { id: true },
      });
      return { kind: "started", id: row.id, context };
    } catch {
      // Someone else asked for the same question at the same moment.
      return { kind: "existing", state: toState(await this.prisma.readingParaphraseMap.findUniqueOrThrow({ where: key, select: ROW_SELECT })) };
    }
  }

  private async run(id: string, context: ReadingQuestionContext): Promise<void> {
    let lastError: unknown;
    for (let attempt = 1; attempt <= MAX_TRIES; attempt += 1) {
      try {
        const generated = await this.ai.generate({
          name: "reading-paraphrase-map",
          system: PARAPHRASE_MAP_SYSTEM,
          prompt: buildParaphraseMapPrompt(context),
          schema: ParaphraseMapOutputSchema,
          maxOutputTokens: 4_096,
          lowLatency: true,
        });
        const map = validateParaphraseMap(generated.data, context);
        await this.prisma.readingParaphraseMap.update({
          where: { id },
          data: { status: "COMPLETED", result: map as unknown as InputJsonValue, provider: generated.provider, model: generated.model, completedAt: new Date() },
        });
        return;
      } catch (error) {
        lastError = error;
        if (!(error instanceof AiError) || !error.transient || attempt === MAX_TRIES) break;
        await new Promise((resolve) => setTimeout(resolve, Math.min(error.retryAfterMs ?? 3_000 * attempt, 10_000)));
      }
    }
    const code = lastError instanceof AiError ? lastError.code : "UNEXPECTED";
    this.logger.warn(`Paraphrase map ${id} failed (${code})`);
    await this.prisma.readingParaphraseMap.update({ where: { id }, data: { status: "FAILED", errorCode: code, completedAt: new Date() } }).catch(() => undefined);
  }

  private context(slug: string, questionId: number): ReadingQuestionContext {
    const lesson = findReadingLesson(slug);
    const question = lesson?.questions.find((entry) => entry.id === questionId);
    if (!lesson || !question) throw new NotFoundException({ code: "QUESTION_NOT_FOUND", message: "Question not found." });
    return { lessonTitle: lesson.title, question, passage: passageFor(lesson, question) };
  }

  private async assertUnderDailyLimit(userId: string): Promise<void> {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const used = await this.prisma.readingParaphraseMap.count({ where: { requestedById: userId, createdAt: { gte: since }, status: { not: "FAILED" } } });
    if (used >= DAILY_PARAPHRASE_MAP_LIMIT) {
      throw new HttpException({ code: "AI_DAILY_LIMIT", message: `You can ask for ${DAILY_PARAPHRASE_MAP_LIMIT} paraphrase maps per day.` }, HttpStatus.TOO_MANY_REQUESTS);
    }
  }
}

function versionOf(context: ReadingQuestionContext): string {
  return contentVersion(answerAffectingContent(context));
}

function isInFlight(row: Row): boolean {
  return (row.status === "PROCESSING" || row.status === "PENDING") && Date.now() - (row.startedAt ?? row.createdAt).getTime() < STALE_AFTER_MS;
}

function toState(row: Row): ParaphraseMapState {
  if (row.status === "COMPLETED") return { questionId: row.questionId, status: "completed", map: row.result as ParaphraseMapResult };
  return { questionId: row.questionId, status: isInFlight(row) ? "processing" : "failed", map: null };
}
