import { BadRequestException, HttpException, HttpStatus, Injectable, ServiceUnavailableException } from "@nestjs/common";
import { Prisma } from "../generated/prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { decodeCursor, encodeCursor, type Page } from "../common/http/pagination";
import { findReadingLesson, type ReadingLesson, type ReadingQuestion } from "../reading/reading-content";
import { PLACEMENT_CONFIG } from "./placement.config";
import {
  breakdownByType,
  estimateListeningBand,
  estimateReadingBand,
  gapToTarget,
  isCooldownExempt,
  overallBand,
  retakeStatus,
  scoreAnswers,
  type KeyedQuestion,
  type ScoredQuestion,
} from "./placement.rules";
import type {
  GoalResource,
  LearnerSummaryResource,
  ListPlacementResultsQuery,
  PlacementListeningQuestion,
  PlacementReadingQuestion,
  PlacementResultResource,
  PlacementSectionResult,
  PlacementTestResource,
  PutGoal,
  SubmitPlacement,
} from "./placement.schema";

const DEFAULT_RESULTS_LIMIT = 5;
const DAY_MS = 24 * 60 * 60 * 1000;

type ListeningRow = {
  questionNumber: number;
  questionType: string;
  questionText: string;
  payload: unknown;
  correctAnswer: string;
  acceptedAnswers: string[];
};

type LoadedTest = {
  reading: { lesson: ReadingLesson; questions: ReadingQuestion[] };
  listening: { title: string; sectionNumber: number; audioUrl: string | null; script: unknown; questions: ListeningRow[] };
};

type StoredAnswers = { version: 1; reading: ScoredQuestion[]; listening: ScoredQuestion[] };

@Injectable()
export class PlacementService {
  constructor(private readonly prisma: PrismaService) {}

  // --- goal -----------------------------------------------------------------

  async getGoal(userId: string): Promise<GoalResource | null> {
    const row = await this.prisma.learnerGoal.findUnique({ where: { userId } });
    return row ? toGoalResource(row) : null;
  }

  async putGoal(userId: string, body: PutGoal): Promise<GoalResource> {
    const data = {
      targetBand: new Prisma.Decimal(body.targetBand),
      examDate: body.examDate ? new Date(`${body.examDate}T00:00:00.000Z`) : null,
      weeklyHours: body.weeklyHours,
    };
    const row = await this.prisma.learnerGoal.upsert({ where: { userId }, create: { userId, ...data }, update: data });
    return toGoalResource(row);
  }

  // --- the test -------------------------------------------------------------

  /** The test without answers. The keys stay on the server; the browser only ever gets them as per-question right/wrong after submitting. */
  async getTest(): Promise<PlacementTestResource> {
    const { reading, listening } = await this.loadTest();
    const { answerLimits, timeLimitMinutes } = PLACEMENT_CONFIG.reading;

    const readingQuestions: PlacementReadingQuestion[] = reading.questions.map((question) => ({
      questionNumber: question.questionNumber,
      questionType: question.questionType,
      questionText: question.questionText,
      instruction: question.groupInstruction,
      options: question.options,
      answerHint: question.options.length ? null : (answerLimits[question.questionType]?.hint ?? null),
    }));

    return {
      reading: {
        title: reading.lesson.title,
        timeLimitMinutes,
        paragraphs: reading.lesson.paragraphs
          .filter((paragraph) => paragraph.passageNumber === PLACEMENT_CONFIG.reading.passageNumber)
          .map((paragraph) => ({ label: paragraph.label, text: paragraph.text })),
        questions: readingQuestions,
      },
      listening: {
        title: listening.title,
        sectionNumber: listening.sectionNumber,
        audioUrl: listening.audioUrl,
        // With a recording the script (which contains the answers) is not sent.
        script: listening.audioUrl ? [] : toScript(listening.script),
        questions: listening.questions.map(toListeningQuestion),
      },
      estimatedMinutes: 30,
    };
  }

  async submit(userId: string, role: string, body: SubmitPlacement): Promise<PlacementResultResource> {
    // Retakes are fine; a loop writing rows is not.
    const recent = await this.prisma.placementResult.count({ where: { userId, takenAt: { gte: new Date(Date.now() - DAY_MS) } } });
    if (recent >= PLACEMENT_CONFIG.maxSubmissionsPerDay) {
      throw new HttpException(
        { code: "PLACEMENT_LIMIT_REACHED", message: "You have taken the entry test several times today. Try again tomorrow." },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // PLAN-03: a retake needs the cooldown to have passed (a redo inside the first 24 hours of a sitting is fine).
    const retake = await this.retakeFor(userId, role);
    if (!retake.availableNow) {
      throw new HttpException(
        {
          code: "PLACEMENT_RETAKE_TOO_SOON",
          message: `The entry test can be retaken once every ${PLACEMENT_CONFIG.retakeCooldownDays} days.`,
          details: { nextAvailableAt: retake.nextAvailableAt, cooldownDays: retake.cooldownDays },
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const { reading, listening } = await this.loadTest();

    const readingScore = scoreAnswers(reading.questions.map(toReadingKey), body.readingAnswers);
    const listeningScore = scoreAnswers(listening.questions.map(toListeningKey), body.listeningAnswers);

    const readingBand = estimateReadingBand(readingScore.correct, readingScore.total);
    const listeningBand = estimateListeningBand(listeningScore.correct, listeningScore.total);
    const overall = overallBand(readingBand, listeningBand);

    const stored: StoredAnswers = { version: 1, reading: readingScore.questions, listening: listeningScore.questions };

    const row = await this.prisma.placementResult.create({
      data: {
        userId,
        readingLessonSlug: reading.lesson.slug,
        readingCorrect: readingScore.correct,
        readingTotal: readingScore.total,
        readingBand: new Prisma.Decimal(readingBand),
        listeningLessonSlug: PLACEMENT_CONFIG.listening.testSlug,
        listeningSectionNumber: listening.sectionNumber,
        listeningCorrect: listeningScore.correct,
        listeningTotal: listeningScore.total,
        listeningBand: new Prisma.Decimal(listeningBand),
        overallBand: new Prisma.Decimal(overall),
        answers: stored as unknown as Prisma.InputJsonValue,
        durationSeconds: body.durationSeconds ?? null,
      },
    });
    return toResultResource(row);
  }

  async listResults(userId: string, query: ListPlacementResultsQuery): Promise<Page<PlacementResultResource>> {
    const limit = query.limit ?? DEFAULT_RESULTS_LIMIT;
    const cursor = query.cursor ? decodeCursor(query.cursor) : null;
    let cursorTime: Date | null = null;
    if (cursor) {
      cursorTime = new Date(cursor.sortValue);
      if (Number.isNaN(cursorTime.getTime())) throw new BadRequestException({ code: "INVALID_CURSOR", message: "The cursor is not one this endpoint issued." });
    }

    const rows = await this.prisma.placementResult.findMany({
      where: {
        userId,
        ...(cursor && cursorTime ? { OR: [{ takenAt: { lt: cursorTime } }, { takenAt: cursorTime, id: { lt: cursor.id } }] } : {}),
      },
      orderBy: [{ takenAt: "desc" }, { id: "desc" }],
      take: limit + 1,
    });

    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    return {
      items: page.map(toResultResource),
      nextCursor: rows.length > limit && last ? encodeCursor({ id: last.id, sortValue: last.takenAt.toISOString() }) : null,
    };
  }

  /** Goal + current baseline in one call: what PLAN-02 and PLAN-03 start from. */
  async getSummary(userId: string, role: string): Promise<LearnerSummaryResource> {
    const [goal, latest] = await Promise.all([
      this.getGoal(userId),
      this.prisma.placementResult.findFirst({ where: { userId }, orderBy: [{ takenAt: "desc" }, { id: "desc" }] }),
    ]);
    const latestPlacement = latest ? toResultResource(latest) : null;
    const placementRetake = await this.retakeFor(userId, role);
    return {
      goal,
      latestPlacement,
      gapToGoal: goal && latestPlacement ? gapToTarget(goal.targetBand, latestPlacement.overallBand) : null,
      placementRequired: role === "LEARNER" && !latest,
      placementRetake,
    };
  }

  /** PLAN-03: can this user submit the entry test right now? Staff roles are exempt from the cooldown (not from the daily cap). */
  async retakeFor(userId: string, role: string, now: Date = new Date()): Promise<{ availableNow: boolean; nextAvailableAt: string | null; cooldownDays: number }> {
    const { retakeCooldownDays, redoWindowHours } = PLACEMENT_CONFIG;
    if (isCooldownExempt(role)) return { availableNow: true, nextAvailableAt: null, cooldownDays: retakeCooldownDays };
    // One day more than the cooldown: a sitting whose first result is older than that cannot still be in its redo window.
    const since = new Date(now.getTime() - (retakeCooldownDays + 1) * DAY_MS);
    const rows = await this.prisma.placementResult.findMany({ where: { userId, takenAt: { gte: since } }, select: { takenAt: true } });
    return { ...retakeStatus(rows.map((row) => row.takenAt), now, retakeCooldownDays, redoWindowHours), cooldownDays: retakeCooldownDays };
  }

  // --- content ----------------------------------------------------------------

  private async loadTest(): Promise<LoadedTest> {
    const { reading: readingConfig, listening: listeningConfig } = PLACEMENT_CONFIG;

    const lesson = findReadingLesson(readingConfig.lessonSlug);
    const readingQuestions = lesson?.questions.filter((question) => question.passageNumber === readingConfig.passageNumber) ?? [];
    if (!lesson || !readingQuestions.length) throw unavailable("Reading");

    const section = await this.prisma.listeningSection.findFirst({
      where: { sectionNumber: listeningConfig.sectionNumber, test: { slug: listeningConfig.testSlug, status: "PUBLISHED" } },
      include: { test: { select: { title: true } }, questions: { orderBy: { questionNumber: "asc" } } },
    });
    if (!section || !section.questions.length) throw unavailable("Listening");

    return {
      reading: { lesson, questions: readingQuestions },
      listening: {
        title: section.title ?? section.test.title,
        sectionNumber: section.sectionNumber,
        audioUrl: section.audioUrl,
        script: section.script,
        questions: section.questions,
      },
    };
  }
}

function unavailable(part: string): ServiceUnavailableException {
  return new ServiceUnavailableException({ code: "PLACEMENT_UNAVAILABLE", message: `The entry test's ${part} part is not available right now.` });
}

const toReadingKey = (question: ReadingQuestion): KeyedQuestion => ({
  questionNumber: question.questionNumber,
  questionType: question.questionType,
  correctAnswer: question.correctAnswer,
  acceptedAnswers: PLACEMENT_CONFIG.reading.acceptedAnswers[question.questionNumber],
});

const toListeningKey = (question: ListeningRow): KeyedQuestion => ({
  questionNumber: question.questionNumber,
  questionType: question.questionType,
  correctAnswer: question.correctAnswer,
  acceptedAnswers: question.acceptedAnswers,
});

function toScript(script: unknown): { speaker?: string; text: string }[] {
  if (!Array.isArray(script)) return [];
  return script.flatMap((line: unknown) => {
    if (!line || typeof line !== "object") return [];
    const { speaker, text } = line as { speaker?: unknown; text?: unknown };
    if (typeof text !== "string") return [];
    return [typeof speaker === "string" ? { speaker, text } : { text }];
  });
}

type OptionItem = { key: string; label: string };
const asOptionItems = (value: unknown): OptionItem[] =>
  Array.isArray(value)
    ? value.flatMap((option: unknown) => {
        if (typeof option === "string") return [{ key: option, label: option }];
        if (option && typeof option === "object" && typeof (option as OptionItem).key === "string" && typeof (option as OptionItem).label === "string") return [{ key: (option as OptionItem).key, label: (option as OptionItem).label }];
        return [];
      })
    : [];

/** Mirrors apps/web's listeningContentAdapter: eight authored types become "pick one" or "type one answer". */
function toListeningQuestion(row: ListeningRow): PlacementListeningQuestion {
  const payload = (row.payload ?? {}) as Record<string, unknown>;
  const str = (value: unknown, fallback: string) => (typeof value === "string" && value ? value : fallback);
  const base = { questionNumber: row.questionNumber, questionType: row.questionType };

  switch (row.questionType) {
    case "MULTIPLE_CHOICE":
      return { ...base, kind: "options", prompt: row.questionText, options: asOptionItems(payload.options) };
    case "MATCHING":
      return { ...base, kind: "options", prompt: str(payload.prompt, row.questionText), options: asOptionItems(payload.options) };
    case "MAP_LABELLING":
      return { ...base, kind: "options", prompt: row.questionText, options: asOptionItems(payload.options) };
    case "FORM_COMPLETION":
      return { ...base, kind: "blank", prompt: str(payload.label, row.questionText), options: [] };
    case "TABLE_COMPLETION":
      return { ...base, kind: "blank", prompt: `${str(payload.rowLabel, "")} — ${str(payload.columnLabel, "")}:`, options: [] };
    default:
      // NOTE / SENTENCE / SUMMARY completion all carry their sentence in `template`.
      return { ...base, kind: "blank", prompt: str(payload.template, row.questionText), options: [] };
  }
}

// --- row to resource ------------------------------------------------------------

type GoalRow = { targetBand: Prisma.Decimal; examDate: Date | null; weeklyHours: number; updatedAt: Date };

function toGoalResource(row: GoalRow): GoalResource {
  return {
    targetBand: row.targetBand.toNumber(),
    examDate: row.examDate ? row.examDate.toISOString().slice(0, 10) : null,
    weeklyHours: row.weeklyHours,
    updatedAt: row.updatedAt.toISOString(),
  };
}

type ResultRow = {
  id: string;
  takenAt: Date;
  readingLessonSlug: string;
  readingCorrect: number;
  readingTotal: number;
  readingBand: Prisma.Decimal;
  listeningLessonSlug: string;
  listeningCorrect: number;
  listeningTotal: number;
  listeningBand: Prisma.Decimal;
  overallBand: Prisma.Decimal;
  answers: unknown;
  durationSeconds: number | null;
};

function asScored(value: unknown): ScoredQuestion[] {
  return Array.isArray(value) ? (value as ScoredQuestion[]) : [];
}

function toResultResource(row: ResultRow): PlacementResultResource {
  const stored = (row.answers ?? {}) as Partial<StoredAnswers>;
  const reading = asScored(stored.reading);
  const listening = asScored(stored.listening);
  // The learner's own typed answers are not echoed back; only right/wrong.
  const flags = (questions: ScoredQuestion[]) => questions.map(({ questionNumber, questionType, correct }) => ({ questionNumber, questionType, correct }));

  const section = (slug: string, correct: number, total: number, band: Prisma.Decimal, questions: ScoredQuestion[]): PlacementSectionResult => ({
    lessonSlug: slug,
    correct,
    total,
    band: band.toNumber(),
    questions: flags(questions),
  });

  return {
    id: row.id,
    takenAt: row.takenAt.toISOString(),
    durationSeconds: row.durationSeconds,
    reading: section(row.readingLessonSlug, row.readingCorrect, row.readingTotal, row.readingBand, reading),
    listening: section(row.listeningLessonSlug, row.listeningCorrect, row.listeningTotal, row.listeningBand, listening),
    overallBand: row.overallBand.toNumber(),
    byType: breakdownByType(reading, listening),
  };
}
