import { Injectable } from "@nestjs/common";
import { ContentVisibilityService } from "../content-visibility/content-visibility.service";
import { PrismaService } from "../prisma/prisma.service";
import { canonicalizeMultiSelectAnswers, findReadingLesson, isReadingAnswerCorrect } from "../reading/reading-content";
import { mockSlugForLesson, SPEAKING_LESSON_PREFIX } from "../speaking/speaking.schema";
import type { GuardQuestion } from "./answer-guard.rules";
import { capContext, listeningContext, readingContext, speakingContext, writingContext, type ResolvedContext, type TutorPageContext, type WritingContextAssessment } from "./tutor-context.rules";

/** Completion / short-answer questions: the learner types a word or phrase taken from the passage or recording. */
const isFreeTextType = (questionType: string) => /COMPLETION|SHORT_ANSWER|DIAGRAM_LABEL/i.test(questionType);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * AI-06 — loads what the learner is looking at, from the server's own
 * content and the learner's own submitted attempts. Anything that does not
 * resolve (an unknown lesson, someone else's attempt, a draft) is simply left
 * out: the tutor then answers without it, as before.
 */
@Injectable()
export class TutorContextService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly visibility: ContentVisibilityService,
  ) {}

  async resolve(userId: string, context: TutorPageContext): Promise<ResolvedContext | null> {
    const attempt = context.attemptRef ? await this.ownSubmittedAttempt(userId, context) : null;
    const lessonSlug = attempt?.lessonId ?? context.lessonSlug;
    if (!lessonSlug) return null;

    const resolved = await this.build(context.skill, lessonSlug, attempt);
    if (!resolved) return null;
    // Keys are kept for the answer guard only while the learner has not submitted this lesson.
    return { label: resolved.label, skill: context.skill, withAttempt: Boolean(attempt), text: capContext(resolved.text), guard: attempt ? [] : (resolved.guard ?? []) };
  }

  /** Only the caller's own, only submitted, and only for the lesson the page names. */
  private async ownSubmittedAttempt(userId: string, context: TutorPageContext) {
    const ref = context.attemptRef!;
    const byId = context.skill !== "READING";
    if (byId && !UUID.test(ref)) return null;
    const attempt = await this.prisma.attempt.findFirst({
      where: { userId, skill: context.skill, status: "SUBMITTED", ...(byId ? { id: ref } : { clientRef: ref }) },
      select: { id: true, lessonId: true, responses: { select: { questionId: true, questionNumber: true, userAnswer: true, isCorrect: true, responseType: true } } },
    });
    if (!attempt || (context.lessonSlug && attempt.lessonId !== context.lessonSlug)) return null;
    return attempt;
  }

  private async build(skill: TutorPageContext["skill"], slug: string, attempt: Awaited<ReturnType<TutorContextService["ownSubmittedAttempt"]>>): Promise<{ label: string; text: string; guard?: GuardQuestion[] } | null> {
    // ADM-02: the tutor does not discuss content learners cannot open — unless this is the learner's own submitted attempt (their review).
    if (!attempt) {
      const status = await this.visibility.statusOf(skill, slug);
      if (status !== null && status !== "PUBLISHED") return null;
    }
    switch (skill) {
      case "READING": {
        const lesson = findReadingLesson(slug);
        if (!lesson) return null;
        const answers = attempt ? canonicalizeMultiSelectAnswers(lesson, new Map(attempt.responses.filter((row) => row.questionId !== null).map((row) => [row.questionId!, row.userAnswer]))) : null;
        const passageText = lesson.paragraphs.map((paragraph) => paragraph.text).join(" ");
        return {
          label: lesson.title,
          text: readingContext(lesson, answers, isReadingAnswerCorrect),
          guard: lesson.questions.map((question) => ({ questionNumber: question.questionNumber, keys: [question.correctAnswer], completion: isFreeTextType(question.questionType), stem: question.questionText, source: passageText, title: lesson.title })),
        };
      }
      case "LISTENING": {
        const test = await this.prisma.listeningTest.findUnique({
          where: { slug },
          select: {
            title: true,
            status: true,
            sections: {
              select: {
                sectionNumber: true,
                title: true,
                questions: { select: { questionNumber: true, questionType: true, questionText: true, correctAnswer: true, acceptedAnswers: true, explanation: true } },
                transcript: { orderBy: { order: "asc" }, select: { speaker: true, text: true } },
              },
            },
          },
        });
        if (!test || test.status === "DRAFT" || (test.status !== "PUBLISHED" && !attempt)) return null;
        const answers = attempt
          ? new Map(attempt.responses.filter((row) => row.questionNumber !== null).map((row) => [row.questionNumber!, { answer: row.userAnswer, isCorrect: row.isCorrect }]))
          : null;
        const transcriptText = test.sections.flatMap((section) => section.transcript.map((segment) => segment.text)).join(" ");
        return {
          label: test.title,
          text: listeningContext(test, answers),
          guard: test.sections.flatMap((section) => section.questions.map((question) => ({ questionNumber: question.questionNumber, keys: [question.correctAnswer, ...question.acceptedAnswers], completion: isFreeTextType(question.questionType), stem: question.questionText, source: transcriptText, title: test.title }))),
        };
      }
      case "WRITING": {
        const task = await this.prisma.writingTask.findUnique({ where: { slug } });
        if (!task || task.status === "DRAFT" || (task.status !== "PUBLISHED" && !attempt)) return null;
        const essay = attempt?.responses.find((row) => row.responseType === "ESSAY")?.userAnswer ?? null;
        const assessment = attempt
          ? await this.prisma.writingAssessment.findFirst({ where: { attemptId: attempt.id, status: "COMPLETED" }, orderBy: { createdAt: "desc" }, select: { estimatedBand: true, result: true } })
          : null;
        const result = (assessment?.result ?? null) as { summary?: string; priorityImprovements?: string[]; criteria?: WritingContextAssessment["criteria"] } | null;
        return {
          label: task.title,
          text: writingContext(task, essay, assessment ? { estimatedBand: assessment.estimatedBand, summary: result?.summary, priorityImprovements: result?.priorityImprovements, criteria: result?.criteria } : null),
        };
      }
      case "SPEAKING": {
        let topicSlugs = [slug];
        let label: string | null = null;
        if (slug.startsWith(SPEAKING_LESSON_PREFIX.mock) || slug.startsWith(SPEAKING_LESSON_PREFIX.live)) {
          const test = await this.prisma.speakingMockTest.findUnique({ where: { slug: mockSlugForLesson(slug) } });
          if (!test) return null;
          topicSlugs = [...test.part1TopicSlugs, test.part2TopicSlug, test.part3TopicSlug];
          label = test.title;
        }
        const topics = await this.prisma.speakingTopic.findMany({
          where: { slug: { in: topicSlugs }, ...(attempt ? { status: { not: "DRAFT" as const } } : { status: "PUBLISHED" as const }) },
          orderBy: { part: "asc" },
          select: { part: true, title: true, usefulExpressions: true, questions: { orderBy: { order: "asc" }, select: { key: true, questionText: true, cueCardPoints: true, cueCardClosing: true } } },
        });
        if (!topics.length) return null;
        const recorded = attempt ? new Set((await this.prisma.speakingRecording.findMany({ where: { attemptId: attempt.id }, select: { questionKey: true } })).map((row) => row.questionKey)) : null;
        return { label: label ?? topics[0].title, text: speakingContext(topics, recorded) };
      }
    }
  }
}
