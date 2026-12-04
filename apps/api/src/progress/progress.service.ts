import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { readingLessons } from "../reading/reading-content";
import { decodeCursor, resolveLimit, toPage, type Page } from "../common/http/pagination";
import { liveLessonIdFor, mockSlugForLesson } from "../speaking/speaking.schema";
import { countWords } from "../writing/word-count";
import {
  buildBuckets,
  bucketKeyFor,
  computeStreak,
  dayKey,
  isRealCompletion,
  percentage,
  resolveLesson,
  shiftDay,
  type AttemptEffort,
  type Catalog,
  type CompletionTarget,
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
const EMPTY_EFFORT: AttemptEffort = { answered: 0, words: 0, recordings: new Map() };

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
        where: { attempt: { ...submitted, skill: { in: ["LISTENING", "READING"] } }, userAnswer: { not: "" } },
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
    const answeredIn = (entries: { row: SubmittedRow }[]) => {
      const ids = new Set(entries.map((entry) => entry.row.id));
      return listeningAnswered.filter((group) => ids.has(group.attemptId)).reduce((sum, group) => sum + group._count._all, 0);
    };
    const questionsAnswered = answeredIn(listening);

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
    // One test done twice (as a mock and with the AI examiner) is one test done.
    const doneMocks = new Set(speaking.filter((entry) => entry.lesson.kind === "MOCK_TEST").map((entry) => mockSlugForLesson(entry.row.lessonId)));
    const byPart = (part: number) => ({
      completed: [...doneTopics].filter((slug) => catalog.speakingTopics.get(slug)?.part === part).length,
      total: totalOf([...catalog.speakingTopics].filter(([, topic]) => topic.part === part).map(([slug]) => slug), "SPEAKING_TOPIC", catalog.hidden, doneTopics),
    });
    const sessionTimes = speaking.map((entry) => entry.row.timeSpentSeconds).filter((value): value is number => value !== null);
    // ADM-02: hidden items count only where this learner completed them (see Catalog.hidden).
    const totalTopics = totalOf(catalog.speakingTopics.keys(), "SPEAKING_TOPIC", catalog.hidden, doneTopics);
    const totalMockTests = totalOf(catalog.speakingMockTests.keys(), "SPEAKING_MOCK", catalog.hidden, doneMocks);
    const speakingTotal = totalTopics + totalMockTests;

    // --- Reading (RD-01: synced from the browser on submit) ----------------
    const reading = ofSkill("READING");
    const readingScored = reading.filter((entry) => entry.row.score !== null && (entry.row.maxScore ?? 0) > 0);
    const readingScore = readingScored.reduce((sum, entry) => sum + (entry.row.score as number), 0);
    const readingMax = readingScored.reduce((sum, entry) => sum + (entry.row.maxScore as number), 0);
    const completedLessons = new Set(reading.map((entry) => entry.row.lessonId)).size;

    // --- Overall ---------------------------------------------------------
    const completedActivities = completedLessons + completedTests + completedTasks + doneTopics.size + doneMocks.size;
    const doneLessons = new Set(reading.map((entry) => entry.row.lessonId));
    const doneTests = new Set(listening.filter((entry) => entry.lesson.kind === "FULL_TEST").map((entry) => entry.row.lessonId));
    const doneTasks = new Set(writing.map((entry) => entry.row.lessonId));
    const totalLessons = totalOf(catalog.reading.keys(), "READING", catalog.hidden, doneLessons);
    const totalTests = totalOf(catalog.listening.keys(), "LISTENING", catalog.hidden, doneTests);
    const totalTasks = totalOf(catalog.writing.keys(), "WRITING", catalog.hidden, doneTasks);
    const totalActivities = totalLessons + totalTests + totalTasks + speakingTotal;
    const studyTimeSeconds = resolved.reduce((sum, entry) => sum + (entry.row.timeSpentSeconds ?? 0), 0);
    const accuracy = maxSum > 0 ? percentage(scoreSum, maxSum) : null;
    // Overall accuracy covers every skill that has an answer key.
    const keyedScore = scoreSum + readingScore;
    const keyedMax = maxSum + readingMax;
    const accuracySkills: ProgressSkill[] = [...(readingMax > 0 ? ["READING" as const] : []), ...(maxSum > 0 ? ["LISTENING" as const] : [])];
    const dated = resolved.map((entry) => entry.row.submittedAt).filter((date): date is Date => date !== null);

    return {
      overall: {
        completedActivities,
        totalActivities,
        percentage: percentage(completedActivities, totalActivities),
        studyTimeSeconds,
        questionsAnswered: questionsAnswered + answeredIn(reading),
        accuracy: keyedMax > 0 ? percentage(keyedScore, keyedMax) : null,
        accuracySkills: accuracySkills.length ? accuracySkills : ["READING", "LISTENING"],
        includedSkills: ["READING", "LISTENING", "WRITING", "SPEAKING"],
        notStoredSkills: [],
        // Attempts arrive newest first (see the orderBy above).
        firstActivityAt: dated.length ? dated[dated.length - 1].toISOString() : null,
        lastActivityAt: dated.length ? dated[0].toISOString() : null,
      },
      skills: {
        reading: {
          stored: true,
          completedLessons,
          totalLessons,
          percentage: percentage(completedLessons, totalLessons),
          submissions: reading.length,
          accuracy: readingMax > 0 ? percentage(readingScore, readingMax) : null,
          lastActivityAt: lastAt(reading),
        },
        listening: {
          completedTests,
          totalTests,
          percentage: percentage(completedTests, totalTests),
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
          totalTasks,
          percentage: percentage(completedTasks, totalTasks),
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
          totalTopics,
          completedMockTests: doneMocks.size,
          totalMockTests,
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
    const [rows, catalog, targets] = await Promise.all([
      this.prisma.attempt.findMany({
        where: { userId, status: "SUBMITTED" },
        select: { id: true, skill: true, lessonId: true, submittedAt: true, timeSpentSeconds: true },
      }),
      this.loadCatalog(),
      this.loadCompletionTargets(),
    ]);
    const efforts = await this.loadEfforts(rows.map((row) => row.id));

    // Only attempts that did the work keep a streak: opening a lesson and
    // submitting it straight away does not count (see isRealCompletion).
    const perDay = new Map<string, { activities: number; studySeconds: number }>();
    for (const row of rows) {
      if (!row.submittedAt || !resolveLesson(row.skill, row.lessonId, catalog)) continue;
      const target = targets.get(`${row.skill}|${row.lessonId}`);
      if (!target || !isRealCompletion(target, efforts.get(row.id) ?? EMPTY_EFFORT)) continue;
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

  /** What finishing each released (not draft) content item takes, keyed `SKILL|lessonId`. */
  private async loadCompletionTargets(): Promise<Map<string, CompletionTarget>> {
    // Not DRAFT, so a learner's own completion of a since-hidden item is still judged against its real target.
    const published = { status: { not: "DRAFT" as const } };
    const [sections, tasks, questions, mocks] = await Promise.all([
      this.prisma.listeningSection.findMany({
        where: { test: published },
        select: { sectionNumber: true, test: { select: { slug: true } }, _count: { select: { questions: true } } },
      }),
      this.prisma.writingTask.findMany({ where: published, select: { slug: true, minimumWords: true } }),
      this.prisma.speakingQuestion.findMany({
        where: { topic: published },
        select: { key: true, part: true, topic: { select: { slug: true } } },
      }),
      this.prisma.speakingMockTest.findMany({
        where: published,
        select: { slug: true, part1TopicSlugs: true, part2TopicSlug: true, part3TopicSlug: true },
      }),
    ]);

    const targets = new Map<string, CompletionTarget>();
    const listeningTotals = new Map<string, number>();
    for (const section of sections) {
      const count = section._count.questions;
      targets.set(`LISTENING|${section.test.slug}:section-${section.sectionNumber}`, { skill: "LISTENING", questions: count });
      listeningTotals.set(section.test.slug, (listeningTotals.get(section.test.slug) ?? 0) + count);
    }
    for (const [slug, count] of listeningTotals) targets.set(`LISTENING|${slug}`, { skill: "LISTENING", questions: count });

    for (const task of tasks) targets.set(`WRITING|${task.slug}`, { skill: "WRITING", minimumWords: task.minimumWords });
    for (const lesson of readingLessons()) targets.set(`READING|${lesson.slug}`, { skill: "READING", questions: lesson.questions.length });

    const byTopic = new Map<string, { key: string; part: number }[]>();
    for (const question of questions) {
      const list = byTopic.get(question.topic.slug) ?? [];
      list.push({ key: question.key, part: question.part });
      byTopic.set(question.topic.slug, list);
    }
    for (const [slug, list] of byTopic) targets.set(`SPEAKING|${slug}`, { skill: "SPEAKING", questions: list });
    for (const mock of mocks) {
      const slugs = [...mock.part1TopicSlugs, mock.part2TopicSlug, mock.part3TopicSlug];
      const questions = slugs.flatMap((slug) => byTopic.get(slug) ?? []);
      targets.set(`SPEAKING|${mock.slug}`, { skill: "SPEAKING", questions });
      // With the AI examiner: the same scripted questions; follow-ups are extra.
      targets.set(`SPEAKING|${liveLessonIdFor(mock.slug)}`, { skill: "SPEAKING", questions });
    }
    return targets;
  }

  /** What each attempt actually contains: answers, essay length, recordings. */
  private async loadEfforts(attemptIds: string[]): Promise<Map<string, AttemptEffort>> {
    const efforts = new Map<string, AttemptEffort>();
    if (attemptIds.length === 0) return efforts;
    const effortOf = (attemptId: string) => {
      let effort = efforts.get(attemptId);
      if (!effort) {
        effort = { answered: 0, words: 0, recordings: new Map() };
        efforts.set(attemptId, effort);
      }
      return effort;
    };

    const [responses, recordings] = await Promise.all([
      this.prisma.attemptResponse.findMany({
        where: { attemptId: { in: attemptIds } },
        select: { attemptId: true, responseType: true, questionNumber: true, userAnswer: true },
      }),
      this.prisma.speakingRecording.findMany({
        where: { attemptId: { in: attemptIds } },
        select: { attemptId: true, questionKey: true, durationMs: true },
      }),
    ]);

    const answeredQuestions = new Map<string, Set<number>>();
    for (const response of responses) {
      if (!response.userAnswer.trim()) continue;
      const effort = effortOf(response.attemptId);
      if (response.responseType === "ESSAY") {
        effort.words = Math.max(effort.words, countWords(response.userAnswer));
      } else if (response.questionNumber !== null) {
        const seen = answeredQuestions.get(response.attemptId) ?? new Set<number>();
        seen.add(response.questionNumber);
        answeredQuestions.set(response.attemptId, seen);
        effort.answered = seen.size;
      }
    }
    for (const recording of recordings) {
      effortOf(recording.attemptId).recordings.set(recording.questionKey, recording.durationMs);
    }
    return efforts;
  }

  private async loadCatalog(): Promise<Catalog> {
    // Everything released (not DRAFT): titles and a learner's own completions must survive a hide.
    const released = { status: { not: "DRAFT" as const } };
    const [listening, writing, topics, mocks, readingHidden] = await Promise.all([
      this.prisma.listeningTest.findMany({ where: released, select: { slug: true, title: true, status: true } }),
      this.prisma.writingTask.findMany({ where: released, select: { slug: true, title: true, task: true, status: true } }),
      this.prisma.speakingTopic.findMany({ where: released, select: { slug: true, title: true, part: true, status: true } }),
      this.prisma.speakingMockTest.findMany({ where: released, select: { slug: true, title: true, status: true } }),
      this.prisma.contentVisibility.findMany({ where: { skill: "READING", hidden: true }, select: { contentId: true } }),
    ]);
    const hidden = new Set<string>();
    for (const row of readingHidden) hidden.add(`READING|${row.contentId}`);
    for (const row of listening) if (row.status !== "PUBLISHED") hidden.add(`LISTENING|${row.slug}`);
    for (const row of writing) if (row.status !== "PUBLISHED") hidden.add(`WRITING|${row.slug}`);
    for (const row of topics) if (row.status !== "PUBLISHED") hidden.add(`SPEAKING_TOPIC|${row.slug}`);
    for (const row of mocks) if (row.status !== "PUBLISHED") hidden.add(`SPEAKING_MOCK|${row.slug}`);
    return {
      listening: new Map(listening.map((test) => [test.slug, { title: test.title }])),
      writing: new Map(writing.map((task) => [task.slug, { title: task.title, task: task.task }])),
      speakingTopics: new Map(topics.map((topic) => [topic.slug, { title: topic.title, part: topic.part }])),
      speakingMockTests: new Map(mocks.map((mock) => [mock.slug, { title: mock.title }])),
      reading: new Map(readingLessons().map((lesson) => [lesson.slug, { title: lesson.title, questions: lesson.questions.length }])),
      hidden,
    };
  }
}

/** Catalogue size as learners see it: visible items, plus hidden ones this learner completed. */
function totalOf(keys: Iterable<string>, prefix: string, hidden: Set<string>, done: Set<string>): number {
  let total = 0;
  for (const key of keys) {
    if (!hidden.has(`${prefix}|${key}`) || done.has(key)) total += 1;
  }
  return total;
}

function emptySkillCounts(): Record<ProgressSkill, number> {
  return Object.fromEntries(SKILLS.map((skill) => [skill, 0])) as Record<ProgressSkill, number>;
}
