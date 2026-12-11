import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { z } from "zod";
import { AiError } from "../../ai/ai.types";
import { AiService } from "../../ai/ai.service";
import { PrismaService } from "../../prisma/prisma.service";
import { SpeakingService } from "../speaking.service";
import { SPEAKING_LESSON_PREFIX, liveLessonIdFor, mockSlugForLesson, type SpeakingMockTestResource } from "../speaking.schema";
import { ExaminerVoiceService } from "./examiner-voice.service";
import {
  FOLLOW_UP_MAX_ANSWER_SECONDS,
  EXAMINER_FILLERS,
  buildExaminerScript,
  followUpKeyFor,
  type ExaminerAskLine,
  type ExaminerLine,
} from "./examiner-script";
import {
  EXAMINER_SYSTEM,
  ExaminerFollowUpSchema,
  MIN_ANSWER_WORDS_FOR_AI,
  buildFollowUpPrompt,
  scriptedFollowUp,
  validateFollowUp,
  wordCount,
} from "./examiner.rules";
import { EntitlementService } from "../../premium/entitlement.service";

/** Past this, the examiner asks a scripted follow-up instead of keeping the learner waiting. */
const AI_FOLLOW_UP_TIMEOUT_MS = 9_000;
/** How long to wait for the uploaded answer's own transcript when the browser sent none. */
const TRANSCRIPT_WAIT_MS = 12_000;
const SCRIPT_CACHE_MS = 5 * 60_000;

export const FollowUpRequestSchema = z
  .object({
    questionKey: z.string().trim().min(1).max(200),
    // What the browser heard while the learner spoke (optional — Chrome and
    // Edge only). Without it the server waits for Azure's transcript.
    transcript: z.string().max(4_000).optional(),
  })
  .strict();

export type FollowUpRequest = z.infer<typeof FollowUpRequestSchema>;

export type ExaminerScriptResource = {
  test: { slug: string; title: string; difficulty: string; estimatedBand: string };
  /** Attempt.lessonId for this test taken with the examiner (spk-live-*). */
  lessonId: string;
  lines: ExaminerLine[];
  /** Short acknowledgements said while a follow-up is being prepared. */
  fillers: ExaminerLine[];
  /** The cue card, shown on screen during Part 2. */
  cueCard: { questionKey: string; questionText: string; points: string[]; closing: string | null } | null;
  voiceAvailable: boolean;
};

export type ExaminerTurnResource = {
  key: string;
  parentKey: string;
  part: number;
  questionText: string;
  source: "AI" | "SCRIPTED";
  maxAnswerSeconds: number;
};

/**
 * AI-05 — the AI examiner: a mock test run as a spoken conversation. The
 * scripted questions come from the mock test; the examiner speaks them
 * (ExaminerVoiceService) and, at fixed points, asks a follow-up built on
 * what the learner just said. Answers are ordinary Speaking recordings on an
 * ordinary Attempt (lessonId spk-live-*), so pronunciation, AI assessment,
 * review, history, progress and streak all work unchanged.
 */
@Injectable()
export class ExaminerService {
  private readonly logger = new Logger(ExaminerService.name);
  private readonly scripts = new Map<string, { at: number; test: SpeakingMockTestResource; lines: ExaminerLine[] }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly speaking: SpeakingService,
    private readonly ai: AiService,
    private readonly voice: ExaminerVoiceService,
    private readonly entitlements: EntitlementService,
  ) {}

  async getScript(slug: string): Promise<ExaminerScriptResource> {
    const { test, lines } = await this.loadScript(slug);
    const cue = test.part2Topic.questions[0];
    return {
      test: { slug: test.slug, title: test.title, difficulty: test.difficulty, estimatedBand: test.estimatedBand },
      lessonId: liveLessonIdFor(test.slug),
      lines,
      fillers: EXAMINER_FILLERS,
      cueCard: cue ? { questionKey: cue.key, questionText: cue.questionText, points: cue.cueCardPoints, closing: cue.cueCardClosing } : null,
      voiceAvailable: this.voice.isConfigured,
    };
  }

  async lineSpeech(slug: string, lineId: string): Promise<Buffer> {
    const { lines } = await this.loadScript(slug);
    const line = [...lines, ...EXAMINER_FILLERS].find((candidate) => candidate.id === lineId);
    if (!line) throw new NotFoundException({ code: "LINE_NOT_FOUND", message: "The examiner has no such line." });
    return this.voice.speech(line.text);
  }

  async turnSpeech(userId: string, attemptId: string, key: string): Promise<Buffer> {
    const turn = await this.prisma.speakingExaminerTurn.findFirst({
      where: { attemptId, key, attempt: { userId } },
      select: { questionText: true },
    });
    if (!turn) throw new NotFoundException({ code: "TURN_NOT_FOUND", message: "The examiner asked no such question." });
    return this.voice.speech(turn.questionText);
  }

  /**
   * The follow-up after the learner's answer to `questionKey`. Idempotent: a
   * second call (a retry, a refresh) returns the follow-up already asked.
   */
  async followUp(userId: string, attemptId: string, body: FollowUpRequest): Promise<ExaminerTurnResource> {
    const attempt = await this.prisma.attempt.findFirst({
      where: { id: attemptId, userId, skill: "SPEAKING" },
      select: { id: true, status: true, lessonId: true },
    });
    if (!attempt || !attempt.lessonId.startsWith(SPEAKING_LESSON_PREFIX.live)) {
      throw new NotFoundException({ code: "ATTEMPT_NOT_FOUND", message: "No examiner session exists for the given id." });
    }
    if (attempt.status !== "IN_PROGRESS") {
      throw new ConflictException({ code: "ATTEMPT_NOT_IN_PROGRESS", message: `The attempt is ${attempt.status}.` });
    }

    const { test, lines } = await this.loadScript(mockSlugForLesson(attempt.lessonId));
    const line = lines.find((candidate): candidate is ExaminerAskLine => candidate.kind === "ask" && candidate.questionKey === body.questionKey);
    if (!line || !line.followUp) {
      throw new BadRequestException({ code: "NO_FOLLOW_UP_HERE", message: "The examiner does not follow up on this question." });
    }

    const key = followUpKeyFor(line.questionKey);
    const existing = await this.prisma.speakingExaminerTurn.findUnique({ where: { attemptId_key: { attemptId: attempt.id, key } } });
    if (existing) return toResource(existing);

    const { question, topicTitle } = locate(test, line.questionKey);
    let questionText: string | null = null;
    let source: "AI" | "SCRIPTED" = "SCRIPTED";
    let model: string | null = null;

    if (line.followUp === "ai" && (line.part === 1 || line.part === 3) && this.ai.isConfigured) {
      const answer = await this.answerTranscript(attempt.id, line.questionKey, body.transcript);
      if (answer && wordCount(answer) >= MIN_ANSWER_WORDS_FOR_AI && (await this.underDailyLimit(userId))) {
        try {
          const input = { part: line.part, topicTitle, questionText: line.text, answer };
          const generated = await withTimeout(
            this.ai.generate({
              name: "examiner-follow-up",
              system: EXAMINER_SYSTEM,
              prompt: buildFollowUpPrompt(input),
              schema: ExaminerFollowUpSchema,
              maxOutputTokens: 512,
              temperature: 0.6,
              lowLatency: true,
              live: true,
            }),
            AI_FOLLOW_UP_TIMEOUT_MS,
          );
          questionText = validateFollowUp(generated.data, input);
          source = "AI";
          model = generated.model;
        } catch (error) {
          // The test goes on either way: a scripted follow-up is asked instead.
          this.logger.warn(`Examiner follow-up fell back to scripted: ${error instanceof AiError ? error.code : error instanceof Error ? error.message : "unknown"}`);
        }
      }
    }

    questionText ??= scriptedFollowUp(line.part, line.questionKey, question?.followUpQuestions ?? []);

    try {
      const created = await this.prisma.speakingExaminerTurn.create({
        data: { attemptId: attempt.id, key, parentKey: line.questionKey, part: line.part, questionText, source, model },
      });
      return toResource(created);
    } catch {
      // A concurrent request created it first.
      const raced = await this.prisma.speakingExaminerTurn.findUniqueOrThrow({ where: { attemptId_key: { attemptId: attempt.id, key } } });
      return toResource(raced);
    }
  }

  private async loadScript(slug: string): Promise<{ test: SpeakingMockTestResource; lines: ExaminerLine[] }> {
    const cached = this.scripts.get(slug);
    if (cached && Date.now() - cached.at < SCRIPT_CACHE_MS) return cached;
    const test = await this.speaking.getMockTest(slug);
    const entry = { at: Date.now(), test, lines: buildExaminerScript(test) };
    this.scripts.set(slug, entry);
    return entry;
  }

  /** The browser's transcript when it has enough words, else Azure's once ready. */
  private async answerTranscript(attemptId: string, questionKey: string, fromBrowser: string | undefined): Promise<string | null> {
    const heard = fromBrowser?.trim() ?? "";
    if (wordCount(heard) >= MIN_ANSWER_WORDS_FOR_AI) return heard;

    const deadline = Date.now() + TRANSCRIPT_WAIT_MS;
    while (Date.now() < deadline) {
      const recording = await this.prisma.speakingRecording.findUnique({
        where: { attemptId_questionKey: { attemptId, questionKey } },
        select: { pronunciation: { select: { status: true, transcript: true } } },
      });
      const status = recording?.pronunciation?.status;
      if (recording && !recording.pronunciation) return heard || null; // pronunciation not configured
      if (status === "COMPLETED") return recording?.pronunciation?.transcript?.trim() || heard || null;
      if (status === "FAILED") return heard || null;
      await new Promise((resolve) => setTimeout(resolve, 1_000));
    }
    return heard || null;
  }

  /** Over the cap, the examiner falls back to the scripted question without any error (a mock test must not stop half way). */
  private async underDailyLimit(userId: string): Promise<boolean> {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    return this.entitlements.hasRoom(userId, "EXAMINER_FOLLOW_UP", () => this.prisma.speakingExaminerTurn.count({ where: { source: "AI", createdAt: { gte: since }, attempt: { userId } } }));
  }
}

function locate(test: SpeakingMockTestResource, questionKey: string) {
  for (const topic of [...test.part1Topics, test.part2Topic, test.part3Topic]) {
    const question = topic.questions.find((candidate) => candidate.key === questionKey);
    if (question) return { question, topicTitle: topic.title };
  }
  return { question: null, topicTitle: test.title };
}

function toResource(turn: { key: string; parentKey: string; part: number; questionText: string; source: string }): ExaminerTurnResource {
  const part = turn.part === 3 ? 3 : turn.part === 2 ? 2 : 1;
  return {
    key: turn.key,
    parentKey: turn.parentKey,
    part,
    questionText: turn.questionText,
    source: turn.source === "AI" ? "AI" : "SCRIPTED",
    maxAnswerSeconds: FOLLOW_UP_MAX_ANSWER_SECONDS[part],
  };
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new AiError("TIMEOUT", `no answer within ${ms}ms`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}
