import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { decodeCursor, resolveLimit, toPage, type Page } from "../common/http/pagination";
import { countWords } from "../writing/word-count";
import {
  buildBuckets,
  bucketKeyFor,
  computeStreak,
  dayKey,
  percentage,
  resolveLesson,
  shiftDay,
  type Catalog,
  type ProgressSkill,
  type ResolvedLesson,
} from "./progress-rules";
import type {
  LatestListeningResult,
  ProgressActivityQuery,
  ProgressActivityResource,
  ProgressHistoryItemResource,
  ProgressHistoryQuery,
  ProgressOverviewResource,
  ProgressStreakQuery,
  ProgressStreakResource,
} from "./progress.schema";

const SKILLS: ProgressSkill[] = ["READING", "LISTENING", "WRITING", "SPEAKING"];

type SubmittedRow = {
  id: string;
  skill: ProgressSkill;
  lessonId: string;
  score: number | null;
  maxScore: number | null;
  bandEstimate: number | null;
  timeSpentSeconds: number | null;
  submittedAt: Date | null;
};

/**
 * Cross-skill progress for the signed-in learner, read from what Reading,
 * Listening, Writing and Speaking already store in Attempt/AttemptResponse/
 * SpeakingRecording. It aggregates and never re-scores: accuracy is the
 * score/maxScore each attempt was saved with, words are counted with
 * Writing's own counter, and no band is produced here.
 *
 * Completion means "this content item has at least one submitted attempt",
 * resolved against the real catalogue, so an attempt whose content no longer
 * exists never inflates anything.
 */
@Injectable()
export class ProgressService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverview(userId: string): Promise<ProgressOverviewResource> {
    const submitted = { userId, status: "SUBMITTED" as const };

    const [attempts, listeningAnswered, essays, recordings, catalog] = await Promise.all([
      this.prisma.attempt.findMany({
        where: submitted,
        orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
        select: { id: true, skill: true, lessonId: true, score: true, maxScore: true, bandEstimate: true, timeSpentSeconds: true, submittedAt: true },
      }),
      // Per attempt, so answers to content that no longer exists can be left out below.
      this.prisma.attemptResponse.groupBy({
        by: ["attemptId"],
        where: { attempt: { ...submitted, skill: "LISTENING" }, userAnswer: { not: "" } },
        _count: { _all: true },
      }),
      this.prisma.attemptResponse.findMany({
        where: { attempt: { ...submitted, skill: "WRITING" }, responseType: "ESSAY" },
        select: { attemptId: true, userAnswer: true },
      }),
      this.prisma.speakingRecording.aggregate({
        where: { userId, attempt: { status: "SUBMITTED" } },
        _sum: { durationMs: true },
      }),
      this.loadCatalog(),
    ]);

    const resolved = attempts
      .map((row) => ({ row: row as SubmittedRow, lesson: resolveLesson(row.skill, row.lessonId, catalog) }))
      .filter((entry): entry is { row: SubmittedRow; lesson: ResolvedLesson } => entry.lesson !== null);
    const ofSkill = (skill: ProgressSkill) => resolved.filter((entry) => entry.row.skill === skill);
    const lastAt = (entries: { row: SubmittedRow }[]) => entries[0]?.row.submittedAt?.toISOString() ?? null;

    // --- Listening -------------------------------------------------------
    const listening = ofSkill("LISTENING");
    const scored = listening.filter((entry) => entry.row.score !== null && (entry.row.maxScore ?? 0) > 0);
    const scoreSum = scored.reduce((sum, entry) => sum + (entry.row.score as number), 0);
    const maxSum = scored.reduce((sum, entry) => sum + (entry.row.maxScore as number), 0);
    const toListeningResult = (entry: { row: SubmittedRow; lesson: ResolvedLesson }): LatestListeningResult => ({
      attemptId: entry.row.id,
      lessonId: entry.row.lessonId,
      title: entry.lesson.title as string,
      section: entry.lesson.kind === "SECTION" ? entry.lesson.section : null,
      score: entry.row.score as number,
      maxScore: entry.row.maxScore as number,
      submittedAt: (entry.row.submittedAt as Date).toISOString(),
    });
    const best = scored.reduce<(typeof scored)[number] | null>((top, entry) => {
      if (!top) return entry;
      const ratio = (entry.row.score as number) / (entry.row.maxScore as number);
      const topRatio = (top.row.score as number) / (top.row.maxScore as number);
      return ratio > topRatio ? entry : top;
    }, null);
    const bands = listening.map((entry) => entry.row.bandEstimate).filter((band): band is number => band !== null);
    const completedTests = new Set(listening.filter((entry) => entry.lesson.kind === "FULL_TEST").map((entry) => entry.row.lessonId)).size;
    const listeningIds = new Set(listening.map((entry) => entry.row.id));
    const questionsAnswered = listeningAnswered
      .filter((group) => listeningIds.has(group.attemptId))
      .reduce((sum, group) => sum + group._count._all, 0);

    // --- Writing ---------------------------------------------------------
    const writing = ofSkill("WRITING");
    const writingIds = new Set(writing.map((entry) => entry.row.id));
    const wordsByAttempt = new Map(
      essays.filter((essay) => writingIds.has(essay.attemptId)).map((essay) => [essay.attemptId, countWords(essay.userAnswer)]),
    );
    const totalWords = [...wordsByAttempt.values()].reduce((sum, words) => sum + words, 0);
    const completedTasks = new Set(writing.map((entry) => entry.row.lessonId)).size;
    const latestWriting = writing[0];

    // --- Speaking --------------------------------------------------------
    const speaking = ofSkill("SPEAKING");
    const doneTopics = new Set(speaking.filter((entry) => entry.lesson.kind === "PART").map((entry) => entry.row.lessonId));
    const doneMocks = new Set(speaking.filter((entry) => entry.lesson.kind === "MOCK_TEST").map((entry) => entry.row.lessonId));
    const byPart = (part: number) => ({
      completed: [...doneTopics].filter((slug) => catalog.speakingTopics.get(slug)?.part === part).length,
      total: [...catalog.speakingTopics.values()].filter((topic) => topic.part === part).length,
    });
    const sessionTimes = speaking.map((entry) => entry.row.timeSpentSeconds).filter((value): value is number => value !== null);
    const speakingTotal = catalog.speakingTopics.size + catalog.speakingMockTests.size;

    // --- Reading (kept in the browser today) ------------------------------
    const reading = ofSkill("READING");

    // --- Overall ---------------------------------------------------------
    const completedActivities = completedTests + completedTasks + doneTopics.size + doneMocks.size;
    const totalActivities = catalog.listening.size + catalog.writing.size + speakingTotal;
    const studyTimeSeconds = resolved.reduce((sum, entry) => sum + (entry.row.timeSpentSeconds ?? 0), 0);
    const accuracy = maxSum > 0 ? percentage(scoreSum, maxSum) : null;
    const dated = resolved.map((entry) => entry.row.submittedAt).filter((date): date is Date => date !== null);

    return {
      overall: {
        completedActivities,
        totalActivities,
        percentage: percentage(completedActivities, totalActivities),
        studyTimeSeconds,
        questionsAnswered,
        accuracy,
        accuracySkills: ["LISTENING"],
        includedSkills: ["LISTENING", "WRITING", "SPEAKING"],
        notStoredSkills: reading.length > 0 ? [] : ["READING"],
        // Attempts arrive newest first (see the orderBy above).
        firstActivityAt: dated.length ? dated[dated.length - 1].toISOString() : null,
        lastActivityAt: dated.length ? dated[0].toISOString() : null,
      },
      skills: {
        reading: { stored: reading.length > 0, submissions: reading.length, lastActivityAt: lastAt(reading) },
        listening: {
          completedTests,
          totalTests: catalog.listening.size,
          percentage: percentage(completedTests, catalog.listening.size),
          sectionPractices: listening.filter((entry) => entry.lesson.kind === "SECTION").length,
          submissions: listening.length,
          questionsAnswered,
          accuracy,
          latest: scored[0] ? toListeningResult(scored[0]) : null,
          best: best ? toListeningResult(best) : null,
          bestBandEstimate: bands.length ? Math.max(...bands) : null,
          lastActivityAt: lastAt(listening),
        },
        writing: {
          completedTasks,
          totalTasks: catalog.writing.size,
          percentage: percentage(completedTasks, catalog.writing.size),
          submissions: writing.length,
          totalWords,
          averageWords: wordsByAttempt.size ? Math.round(totalWords / wordsByAttempt.size) : null,
          latest:
            latestWriting && latestWriting.lesson.kind === "TASK"
              ? {
                  attemptId: latestWriting.row.id,
                  lessonId: latestWriting.row.lessonId,
                  title: latestWriting.lesson.title,
                  task: latestWriting.lesson.task,
                  wordCount: wordsByAttempt.get(latestWriting.row.id) ?? 0,
                  submittedAt: (latestWriting.row.submittedAt as Date).toISOString(),
                }
              : null,
          lastActivityAt: lastAt(writing),
        },
        speaking: {
          completedTopics: doneTopics.size,
          totalTopics: catalog.speakingTopics.size,
          completedMockTests: doneMocks.size,
          totalMockTests: catalog.speakingMockTests.size,
          percentage: percentage(doneTopics.size + doneMocks.size, speakingTotal),
          byPart: { "1": byPart(1), "2": byPart(2), "3": byPart(3) },
          sessions: speaking.length,
          totalSpeakingSeconds: Math.round((recordings._sum.durationMs ?? 0) / 1000),
          averageSessionSeconds: sessionTimes.length
            ? Math.round(sessionTimes.reduce((sum, value) => sum + value, 0) / sessionTimes.length)
            : null,
          lastActivityAt: lastAt(speaking),
        },
      },
    };
  }

  async getActivity(userId: string, query: ProgressActivityQuery): Promise<ProgressActivityResource> {
    const now = new Date();
    const [first, catalog] = await Promise.all([
      this.prisma.attempt.findFirst({
        where: { userId, status: "SUBMITTED", ...(query.skill ? { skill: query.skill } : {}) },
        orderBy: { submittedAt: "asc" },
        select: { submittedAt: true },
      }),
      this.loadCatalog(),
    ]);
    const buckets = buildBuckets(query.range, query.tz, now, first?.submittedAt ?? null);

    const rows = buckets.keys.length
      ? await this.prisma.attempt.findMany({
          where: {
            userId,
            status: "SUBMITTED",
            ...(query.skill ? { skill: query.skill } : {}),
            ...(buckets.since ? { submittedAt: { gte: buckets.since } } : {}),
          },
          select: { skill: true, lessonId: true, submittedAt: true, timeSpentSeconds: true },
        })
      : [];

    const byKey = new Map(
      buckets.keys.map((key) => [key, { key, total: 0, studySeconds: 0, bySkill: emptySkillCounts() }]),
    );
    for (const row of rows) {
      if (!row.submittedAt || !resolveLesson(row.skill, row.lessonId, catalog)) continue;
      const bucket = byKey.get(bucketKeyFor(row.submittedAt, query.tz, buckets.granularity));
      if (!bucket) continue;
      bucket.total += 1;
      bucket.bySkill[row.skill] += 1;
      bucket.studySeconds += row.timeSpentSeconds ?? 0;
    }

    const list = [...byKey.values()];
    return {
      range: query.range,
      timeZone: query.tz,
      granularity: buckets.granularity,
      buckets: list,
      totals: {
        activities: list.reduce((sum, bucket) => sum + bucket.total, 0),
        studySeconds: list.reduce((sum, bucket) => sum + bucket.studySeconds, 0),
      },
    };
  }

  /**
   * The study streak: days (in the learner's zone) with at least one
   * completed activity in any skill, counted with the same content rules as
   * everything else here.
   */
  async getStreak(userId: string, query: ProgressStreakQuery): Promise<ProgressStreakResource> {
    const [rows, catalog] = await Promise.all([
      this.prisma.attempt.findMany({
        where: { userId, status: "SUBMITTED" },
        select: { skill: true, lessonId: true, submittedAt: true, timeSpentSeconds: true },
      }),
      this.loadCatalog(),
    ]);

    const perDay = new Map<string, { activities: number; studySeconds: number }>();
    for (const row of rows) {
      if (!row.submittedAt || !resolveLesson(row.skill, row.lessonId, catalog)) continue;
      const day = dayKey(row.submittedAt, query.tz);
      const entry = perDay.get(day) ?? { activities: 0, studySeconds: 0 };
      entry.activities += 1;
      entry.studySeconds += row.timeSpentSeconds ?? 0;
      perDay.set(day, entry);
    }

    const today = dayKey(new Date(), query.tz);
    const streak = computeStreak(new Set(perDay.keys()), today);
    const dayView = (date: string) => ({ date, activities: perDay.get(date)?.activities ?? 0, studySeconds: perDay.get(date)?.studySeconds ?? 0 });
    const days = [...perDay.keys()].sort();

    return {
      timeZone: query.tz,
      currentStreak: streak.current,
      longestStreak: streak.longest,
      activeToday: streak.activeToday,
      lastActiveDate: days.length ? days[days.length - 1] : null,
      today: dayView(today),
      week: Array.from({ length: 7 }, (_, index) => dayView(shiftDay(today, index - 6))),
    };
  }

  async getHistory(userId: string, query: ProgressHistoryQuery): Promise<Page<ProgressHistoryItemResource>> {
    const limit = resolveLimit(query.limit);
    const cursor = query.cursor ? decodeCursor(query.cursor) : null;
    const cursorDate = cursor ? new Date(cursor.sortValue) : null;

    const [rows, catalog] = await Promise.all([
      this.prisma.attempt.findMany({
        where: {
          userId,
          status: "SUBMITTED",
          ...(query.skill ? { skill: query.skill } : {}),
          ...(cursorDate && cursor
            ? { OR: [{ submittedAt: { lt: cursorDate } }, { submittedAt: cursorDate, id: { lt: cursor.id } }] }
            : {}),
        },
        orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
        take: limit + 1,
        select: {
          id: true,
          skill: true,
          lessonId: true,
          mode: true,
          score: true,
          maxScore: true,
          bandEstimate: true,
          timeSpentSeconds: true,
          submittedAt: true,
          responses: { where: { responseType: "ESSAY" }, select: { userAnswer: true }, take: 1 },
          _count: { select: { responses: { where: { userAnswer: { not: "" } } }, speakingRecordings: true } },
        },
      }),
      this.loadCatalog(),
    ]);

    // Speaking durations for this page only, in one grouped query.
    const speakingIds = rows.filter((row) => row.skill === "SPEAKING").map((row) => row.id);
    const durations = speakingIds.length
      ? await this.prisma.speakingRecording.groupBy({
          by: ["attemptId"],
          where: { userId, attemptId: { in: speakingIds } },
          _sum: { durationMs: true },
        })
      : [];
    const durationByAttempt = new Map(durations.map((group) => [group.attemptId, group._sum.durationMs ?? 0]));

    const items = rows.map((row): ProgressHistoryItemResource => {
      const lesson = resolveLesson(row.skill, row.lessonId, catalog);
      const isListening = row.skill === "LISTENING";
      const hasScore = isListening && row.score !== null && (row.maxScore ?? 0) > 0;
      return {
        attemptId: row.id,
        skill: row.skill,
        lessonId: row.lessonId,
        title: lesson?.title ?? null,
        kind: lesson?.kind ?? null,
        section: lesson?.kind === "SECTION" ? lesson.section : null,
        task: lesson?.kind === "TASK" ? lesson.task : null,
        part: lesson?.kind === "PART" ? lesson.part : null,
        mode: row.mode,
        submittedAt: (row.submittedAt as Date).toISOString(),
        timeSpentSeconds: row.timeSpentSeconds,
        score: hasScore ? row.score : null,
        maxScore: hasScore ? row.maxScore : null,
        accuracy: hasScore ? percentage(row.score as number, row.maxScore as number) : null,
        bandEstimate: isListening ? row.bandEstimate : null,
        questionsAnswered: isListening ? row._count.responses : null,
        wordCount: row.skill === "WRITING" ? countWords(row.responses[0]?.userAnswer ?? "") : null,
        recordingCount: row.skill === "SPEAKING" ? row._count.speakingRecordings : null,
        speakingSeconds: row.skill === "SPEAKING" ? Math.round((durationByAttempt.get(row.id) ?? 0) / 1000) : null,
      };
    });

    return toPage(items, limit, (item) => ({ id: item.attemptId, sortValue: item.submittedAt }));
  }

  private async loadCatalog(): Promise<Catalog> {
    const published = { status: "PUBLISHED" as const };
    const [listening, writing, topics, mocks] = await Promise.all([
      this.prisma.listeningTest.findMany({ where: published, select: { slug: true, title: true } }),
      this.prisma.writingTask.findMany({ where: published, select: { slug: true, title: true, task: true } }),
      this.prisma.speakingTopic.findMany({ where: published, select: { slug: true, title: true, part: true } }),
      this.prisma.speakingMockTest.findMany({ where: published, select: { slug: true, title: true } }),
    ]);
    return {
      listening: new Map(listening.map((test) => [test.slug, { title: test.title }])),
      writing: new Map(writing.map((task) => [task.slug, { title: task.title, task: task.task }])),
      speakingTopics: new Map(topics.map((topic) => [topic.slug, { title: topic.title, part: topic.part }])),
      speakingMockTests: new Map(mocks.map((mock) => [mock.slug, { title: mock.title }])),
    };
  }
}

function emptySkillCounts(): Record<ProgressSkill, number> {
  return Object.fromEntries(SKILLS.map((skill) => [skill, 0])) as Record<ProgressSkill, number>;
}
