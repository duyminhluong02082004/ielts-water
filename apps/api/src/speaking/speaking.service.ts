import { Injectable, NotFoundException } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/current-user";
import { ContentVisibilityService, unavailable } from "../content-visibility/content-visibility.service";
import { PrismaService } from "../prisma/prisma.service";
import { decodeCursor, resolveLimit, toPage, type Page } from "../common/http/pagination";
import {
  SPEAKING_LESSON_PREFIX,
  mockSlugForLesson,
  type ListSpeakingTopicsQuery,
  type SpeakingMockTestResource,
  type SpeakingMockTestSummaryResource,
  type SpeakingProgressResource,
  type SpeakingQuestionResource,
  type SpeakingTopicResource,
  type SpeakingTopicSummaryResource,
} from "./speaking.schema";
import type { PaginationQuery } from "../common/http/pagination";

/**
 * Speaking content (public, authored material) and the caller's own progress.
 * Flat Controller -> Service -> PrismaService, like every other module.
 */
@Injectable()
export class SpeakingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly visibility: ContentVisibilityService,
  ) {}

  async listTopics(query: ListSpeakingTopicsQuery): Promise<Page<SpeakingTopicSummaryResource>> {
    const limit = resolveLimit(query.limit);
    const cursor = query.cursor ? decodeCursor(query.cursor) : null;

    const rows = await this.prisma.speakingTopic.findMany({
      where: {
        status: "PUBLISHED",
        ...(query.part ? { part: query.part } : {}),
        ...(query.category ? { category: query.category } : {}),
        ...(query.difficulty ? { difficulty: query.difficulty } : {}),
        ...(query.band ? { estimatedBand: query.band } : {}),
        ...(cursor
          ? {
              OR: [
                { title: { gt: cursor.sortValue } },
                { title: cursor.sortValue, id: { gt: cursor.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ title: "asc" }, { id: "asc" }],
      take: limit + 1,
      include: { questions: { select: { questionText: true }, orderBy: { order: "asc" } } },
    });

    return toPage(rows.map(toTopicSummary), limit, (row) => ({ id: row.id, sortValue: row.title }));
  }

  async getTopic(slug: string, viewer: AuthenticatedUser | null = null, draftStartedAt?: Date): Promise<SpeakingTopicResource> {
    const row = await this.prisma.speakingTopic.findUnique({
      where: { slug },
      include: topicInclude,
    });
    if (!row) throw topicNotFound();
    // ADM-02: hidden content stays readable for an admin and for a learner who already has an attempt on it.
    if (row.status !== "PUBLISHED") {
      const { allowed } = await this.visibility.readAccess("SPEAKING", slug, viewer, draftStartedAt);
      if (!allowed) throw unavailable(row.status);
    }
    return toTopicResource(row);
  }

  async listMockTests(query: PaginationQuery): Promise<Page<SpeakingMockTestSummaryResource>> {
    const limit = resolveLimit(query.limit);
    const cursor = query.cursor ? decodeCursor(query.cursor) : null;

    const rows = await this.prisma.speakingMockTest.findMany({
      where: {
        status: "PUBLISHED",
        ...(cursor
          ? { OR: [{ slug: { gt: cursor.sortValue } }, { slug: cursor.sortValue, id: { gt: cursor.id } }] }
          : {}),
      },
      orderBy: [{ slug: "asc" }, { id: "asc" }],
      take: limit + 1,
    });

    return toPage(rows.map(toMockTestSummary), limit, (row) => ({ id: row.id, sortValue: row.slug }));
  }

  async getMockTest(slug: string, viewer: AuthenticatedUser | null = null, draftStartedAt?: Date): Promise<SpeakingMockTestResource> {
    const test = await this.prisma.speakingMockTest.findUnique({ where: { slug } });
    if (!test) throw mockTestNotFound();
    // ADM-02: see getTopic. The parts of an admin-visible or already-attempted mock test are read regardless of their own status.
    const unrestricted = test.status !== "PUBLISHED";
    if (unrestricted) {
      const { allowed } = await this.visibility.readAccess("SPEAKING", slug, viewer, draftStartedAt);
      if (!allowed) throw unavailable(test.status);
    }

    const slugs = [...test.part1TopicSlugs, test.part2TopicSlug, test.part3TopicSlug];
    const topics = await this.prisma.speakingTopic.findMany({
      where: { slug: { in: slugs }, ...(unrestricted ? (viewer?.role === "ADMIN" ? {} : { status: { not: "DRAFT" as const } }) : { status: "PUBLISHED" as const }) },
      include: topicInclude,
    });
    const bySlug = new Map(topics.map((topic) => [topic.slug, toTopicResource(topic)]));

    const part1Topics = test.part1TopicSlugs.map((topicSlug) => bySlug.get(topicSlug));
    const part2Topic = bySlug.get(test.part2TopicSlug);
    const part3Topic = bySlug.get(test.part3TopicSlug);

    // A mock test whose parts no longer resolve is broken content, not a
    // partial test to hand a learner — treat it as absent.
    if (part1Topics.some((topic) => !topic) || !part2Topic || !part3Topic) throw mockTestNotFound();

    return {
      ...toMockTestSummary(test),
      part1Topics: part1Topics as SpeakingTopicResource[],
      part2Topic,
      part3Topic,
    };
  }

  /**
   * The question keys a session for `lessonId` may record against — so an
   * upload can be refused when it names a question from some other lesson.
   * Empty when the lesson does not exist.
   */
  async questionKeysForLesson(lessonId: string): Promise<Set<string>> {
    let topicSlugs: string[];

    if (lessonId.startsWith(SPEAKING_LESSON_PREFIX.mock) || lessonId.startsWith(SPEAKING_LESSON_PREFIX.live)) {
      const test = await this.prisma.speakingMockTest.findUnique({ where: { slug: mockSlugForLesson(lessonId) } });
      if (!test) return new Set();
      topicSlugs = [...test.part1TopicSlugs, test.part2TopicSlug, test.part3TopicSlug];
    } else {
      topicSlugs = [lessonId];
    }

    const questions = await this.prisma.speakingQuestion.findMany({
      where: { topic: { slug: { in: topicSlugs } } },
      select: { key: true },
    });
    return new Set(questions.map((question) => question.key));
  }

  async getProgress(userId: string): Promise<SpeakingProgressResource> {
    const where = { userId, skill: "SPEAKING" as const, status: "SUBMITTED" as const };
    const prefixCount = (prefix: string) =>
      this.prisma.attempt.count({ where: { ...where, lessonId: { startsWith: prefix } } });

    const [total, part1, part2, part3, mock, sessionTime, recordingStats, recent] = await Promise.all([
      this.prisma.attempt.count({ where }),
      prefixCount(SPEAKING_LESSON_PREFIX.part1),
      prefixCount(SPEAKING_LESSON_PREFIX.part2),
      prefixCount(SPEAKING_LESSON_PREFIX.part3),
      // A test taken with the AI examiner is a full mock test too.
      this.prisma.attempt.count({
        where: {
          ...where,
          OR: [{ lessonId: { startsWith: SPEAKING_LESSON_PREFIX.mock } }, { lessonId: { startsWith: SPEAKING_LESSON_PREFIX.live } }],
        },
      }),
      this.prisma.attempt.aggregate({ where, _avg: { timeSpentSeconds: true } }),
      // Only recordings that belong to a finished session count — an
      // abandoned or still-open session's audio is not practice done yet.
      this.prisma.speakingRecording.aggregate({
        where: { userId, attempt: { status: "SUBMITTED" } },
        _count: { _all: true },
        _avg: { durationMs: true },
      }),
      this.prisma.attempt.findMany({
        where,
        orderBy: { submittedAt: "desc" },
        take: 10,
        select: {
          id: true,
          lessonId: true,
          submittedAt: true,
          timeSpentSeconds: true,
          _count: { select: { speakingRecordings: true } },
        },
      }),
    ]);

    const avgRecordingMs = recordingStats._avg.durationMs;
    const avgSessionSeconds = sessionTime._avg.timeSpentSeconds;

    return {
      totalSessions: total,
      practiceSessions: total - mock,
      mockTestsCompleted: mock,
      part1Sessions: part1,
      part2Sessions: part2,
      part3Sessions: part3,
      totalRecordings: recordingStats._count._all,
      averageRecordingSeconds: avgRecordingMs === null ? null : Math.round(avgRecordingMs / 1000),
      averageSessionSeconds: avgSessionSeconds === null ? null : Math.round(avgSessionSeconds),
      recentSessions: recent.map((attempt) => ({
        attemptId: attempt.id,
        lessonId: attempt.lessonId,
        submittedAt: attempt.submittedAt?.toISOString() ?? null,
        timeSpentSeconds: attempt.timeSpentSeconds,
        recordingCount: attempt._count.speakingRecordings,
      })),
    };
  }
}

const topicInclude = {
  questions: { orderBy: { order: "asc" as const }, include: { vocabulary: { orderBy: { word: "asc" as const } } } },
};

function topicNotFound(): NotFoundException {
  return new NotFoundException({
    code: "SPEAKING_TOPIC_NOT_FOUND",
    message: "No Speaking topic exists for the given slug.",
  });
}

function mockTestNotFound(): NotFoundException {
  return new NotFoundException({
    code: "SPEAKING_MOCK_TEST_NOT_FOUND",
    message: "No Speaking mock test exists for the given slug.",
  });
}

type TopicRowBase = {
  id: string;
  slug: string;
  part: number;
  title: string;
  category: string;
  difficulty: string;
  estimatedBand: string;
  description: string;
  relatedTopicSlug: string | null;
};

function toTopicSummary(
  row: TopicRowBase & { questions: { questionText: string }[] },
): SpeakingTopicSummaryResource {
  return {
    id: row.id,
    slug: row.slug,
    part: row.part,
    title: row.title,
    category: row.category,
    difficulty: row.difficulty,
    estimatedBand: row.estimatedBand,
    description: row.description,
    relatedTopicSlug: row.relatedTopicSlug,
    questionCount: row.questions.length,
    preview: row.questions[0]?.questionText ?? "",
  };
}

type QuestionRow = Omit<SpeakingQuestionResource, "vocabulary"> & {
  vocabulary: SpeakingQuestionResource["vocabulary"];
};

function toTopicResource(
  row: TopicRowBase & {
    usefulExpressions: string[];
    origin: string;
    author: string;
    sourceTitle: string | null;
    sourceUrl: string | null;
    licence: string | null;
    questions: QuestionRow[];
  },
): SpeakingTopicResource {
  return {
    ...toTopicSummary(row),
    usefulExpressions: row.usefulExpressions,
    origin: row.origin,
    author: row.author,
    sourceTitle: row.sourceTitle,
    sourceUrl: row.sourceUrl,
    licence: row.licence,
    questions: row.questions.map((question) => ({
      key: question.key,
      order: question.order,
      part: question.part,
      questionType: question.questionType,
      questionText: question.questionText,
      cueCardPoints: question.cueCardPoints,
      cueCardClosing: question.cueCardClosing,
      followUpQuestions: question.followUpQuestions,
      discussionFocus: question.discussionFocus,
      difficulty: question.difficulty,
      estimatedBand: question.estimatedBand,
      recommendedSeconds: question.recommendedSeconds,
      preparationSeconds: question.preparationSeconds,
      sampleAnswer: question.sampleAnswer,
      vocabulary: question.vocabulary.map((entry) => ({
        word: entry.word,
        ipa: entry.ipa,
        meaning: entry.meaning,
        example: entry.example,
        partOfSpeech: entry.partOfSpeech,
        difficulty: entry.difficulty,
      })),
    })),
  };
}

function toMockTestSummary(row: {
  id: string;
  slug: string;
  title: string;
  difficulty: string;
  estimatedBand: string;
  part1TopicSlugs: string[];
  part2TopicSlug: string;
  part3TopicSlug: string;
}): SpeakingMockTestSummaryResource {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    difficulty: row.difficulty,
    estimatedBand: row.estimatedBand,
    part1TopicSlugs: row.part1TopicSlugs,
    part2TopicSlug: row.part2TopicSlug,
    part3TopicSlug: row.part3TopicSlug,
  };
}
