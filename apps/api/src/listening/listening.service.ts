import { Injectable, NotFoundException } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/current-user";
import { ContentVisibilityService, unavailable } from "../content-visibility/content-visibility.service";
import { PrismaService } from "../prisma/prisma.service";
import { decodeCursor, resolveLimit, toPage, type Page } from "../common/http/pagination";
import type {
  ListListeningTestsQuery,
  ListeningProgressResource,
  ListeningQuestionResource,
  ListeningQuestionWithSectionResource,
  ListeningSectionTranscriptResource,
  ListeningTestResource,
  ListeningTestSummaryResource,
} from "./listening.schema";

/**
 * Listening content — read-only, public (this is authored material, not a
 * learner's own data, same reasoning Reading's lesson bundle is public).
 * Progress is the one exception: it reads the caller's own Attempt rows.
 *
 * Flat Controller -> Service -> PrismaService, no repository layer — matches
 * every other module in this app (attempts, vocabulary, auth).
 */
@Injectable()
export class ListeningService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly visibility: ContentVisibilityService,
  ) {}

  async listTests(query: ListListeningTestsQuery): Promise<Page<ListeningTestSummaryResource>> {
    const limit = resolveLimit(query.limit);
    const cursor = query.cursor ? decodeCursor(query.cursor) : null;

    const rows = await this.prisma.listeningTest.findMany({
      where: {
        status: "PUBLISHED",
        ...(query.topic ? { topic: query.topic } : {}),
        ...(query.difficulty ? { difficulty: query.difficulty } : {}),
        ...(query.questionType
          ? { sections: { some: { questions: { some: { questionType: query.questionType } } } } }
          : {}),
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
      include: { sections: { select: { _count: { select: { questions: true } } } } },
    });

    const items = rows.map(toSummaryResource);

    return toPage(items, limit, (row) => ({ id: row.id, sortValue: row.title }));
  }

  async getTestBySlug(slug: string, viewer: AuthenticatedUser | null = null, draftStartedAt?: Date): Promise<ListeningTestResource> {
    const row = await this.prisma.listeningTest.findUnique({
      where: { slug },
      include: {
        sections: {
          orderBy: { sectionNumber: "asc" },
          include: {
            questions: { orderBy: { questionNumber: "asc" } },
            transcript: { orderBy: { order: "asc" } },
          },
        },
        vocabulary: true,
      },
    });

    if (!row) throw notFound();
    // ADM-02: hidden content stays readable for an admin and for a learner who already has an attempt on it.
    if (row.status !== "PUBLISHED") {
      const { allowed } = await this.visibility.readAccess("LISTENING", slug, viewer, draftStartedAt);
      if (!allowed) throw unavailable(row.status);
    }

    return toTestResource(row);
  }

  async getQuestionsBySlug(slug: string, viewer: AuthenticatedUser | null = null, draftStartedAt?: Date): Promise<ListeningQuestionWithSectionResource[]> {
    const test = await this.getTestBySlug(slug, viewer, draftStartedAt);

    return test.sections.flatMap((section) =>
      section.questions.map((question) => ({ ...question, sectionNumber: section.sectionNumber })),
    );
  }

  async getTranscriptBySlug(slug: string, viewer: AuthenticatedUser | null = null, draftStartedAt?: Date): Promise<ListeningSectionTranscriptResource[]> {
    const test = await this.getTestBySlug(slug, viewer, draftStartedAt);

    return test.sections.map((section) => ({
      sectionNumber: section.sectionNumber,
      title: section.title,
      segments: section.transcript,
    }));
  }

  async getProgress(userId: string): Promise<ListeningProgressResource> {
    const where = { userId, skill: "LISTENING" as const, status: "SUBMITTED" as const };

    const [aggregate, recent] = await Promise.all([
      this.prisma.attempt.aggregate({
        where,
        _count: { _all: true },
        _avg: { score: true, maxScore: true, bandEstimate: true },
      }),
      this.prisma.attempt.findMany({
        where,
        orderBy: { submittedAt: "desc" },
        take: 10,
        select: {
          id: true,
          lessonId: true,
          submittedAt: true,
          score: true,
          maxScore: true,
          bandEstimate: true,
        },
      }),
    ]);

    return {
      testsCompleted: aggregate._count._all,
      averageScore: aggregate._avg.score,
      averageMaxScore: aggregate._avg.maxScore,
      averageBand: aggregate._avg.bandEstimate,
      recentAttempts: recent.map((attempt) => ({
        attemptId: attempt.id,
        lessonId: attempt.lessonId,
        submittedAt: attempt.submittedAt?.toISOString() ?? null,
        score: attempt.score,
        maxScore: attempt.maxScore,
        bandEstimate: attempt.bandEstimate,
      })),
    };
  }
}

function notFound(): NotFoundException {
  return new NotFoundException({
    code: "LISTENING_TEST_NOT_FOUND",
    message: "No Listening test exists for the given slug.",
  });
}

type SummaryRow = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  topic: string;
  difficulty: string;
  estimatedBand: number | null;
  durationMinutes: number;
  sections: { _count: { questions: number } }[];
};

function toSummaryResource(row: SummaryRow): ListeningTestSummaryResource {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    topic: row.topic,
    difficulty: row.difficulty,
    estimatedBand: row.estimatedBand,
    durationMinutes: row.durationMinutes,
    sectionCount: row.sections.length,
    questionCount: row.sections.reduce((sum, section) => sum + section._count.questions, 0),
  };
}

type QuestionRow = {
  id: string;
  questionNumber: number;
  questionType: ListeningQuestionResource["questionType"];
  questionText: string;
  payload: unknown;
  correctAnswer: string;
  acceptedAnswers: string[];
  explanation: string;
  difficulty: string | null;
  skill: string | null;
  keywords: string[];
};

type TranscriptRow = {
  id: string;
  order: number;
  speaker: string | null;
  text: string;
  startTime: number;
  endTime: number;
};

type TestRow = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  topic: string;
  difficulty: string;
  estimatedBand: number | null;
  durationMinutes: number;
  sourceType: string;
  source: string;
  sections: {
    id: string;
    sectionNumber: number;
    title: string | null;
    description: string | null;
    audioUrl: string | null;
    script: unknown;
    questions: QuestionRow[];
    transcript: TranscriptRow[];
  }[];
  vocabulary: {
    id: string;
    slug: string;
    term: string;
    ipa: string | null;
    meaning: string;
    example: string | null;
    audioUrl: string | null;
    timestampSeconds: number | null;
    sectionId: string | null;
  }[];
};

function toTestResource(row: TestRow): ListeningTestResource {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    topic: row.topic,
    difficulty: row.difficulty,
    estimatedBand: row.estimatedBand,
    durationMinutes: row.durationMinutes,
    sourceType: row.sourceType,
    source: row.source,
    sections: row.sections.map((section) => ({
      id: section.id,
      sectionNumber: section.sectionNumber,
      title: section.title,
      description: section.description,
      audioUrl: section.audioUrl,
      script: section.script,
      questions: section.questions,
      transcript: section.transcript,
    })),
    vocabulary: row.vocabulary,
  };
}
