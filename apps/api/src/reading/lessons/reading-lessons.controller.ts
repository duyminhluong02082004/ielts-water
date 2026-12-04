import { Body, Controller, Get, HttpCode, NotFoundException, Param, Post, Query, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { OptionalUserGuard, Viewer, type AuthenticatedUser } from "../../auth/current-user";
import { ContentVisibilityService, parseStartedAt } from "../../content-visibility/content-visibility.service";
import { ZodBodyPipe } from "../../common/validation/zod-body.pipe";
import { canonicalizeMultiSelectAnswers, findReadingLesson, isReadingAnswerCorrect, readingLessons, type ReadingLesson, type ReadingQuestion } from "../reading-content";

/**
 * MOB-04 — the published Reading lessons for clients that do not bundle them
 * (the mobile app; the website renders its own authored copy).
 *
 * A lesson is served without its answers; `check` marks a set of answers with
 * the website's own rule (trim, collapse spaces, ignore case) and returns the
 * keys, the teacher's explanation and evidence. Public, like the content: the
 * website already ships every key in its page code, so hiding them here
 * protects nothing. A learner's attempt is saved separately, through
 * /attempts, exactly as the website syncs one.
 */

export type ReadingLessonSummary = {
  slug: string;
  title: string;
  passageCount: number;
  questionCount: number;
  questionTypes: string[];
};

export type ReadingLessonForPractice = {
  slug: string;
  title: string;
  paragraphs: ReadingLesson["paragraphs"];
  questions: Omit<ReadingQuestion, "correctAnswer" | "evidenceParagraphId" | "evidenceText" | "explanationVi">[];
};

export type ReadingCheckResult = {
  score: number;
  maxScore: number;
  results: {
    questionId: number;
    userAnswer: string;
    correctAnswer: string;
    isCorrect: boolean;
    explanationVi: string;
    evidenceParagraphId: string | null;
    evidenceText: string | null;
  }[];
};

const CheckSchema = z
  .object({
    // ADM-02: when the learner began this attempt (their device keeps the draft). A hidden lesson is still
    // checked for a draft begun before the hide, inside the 24 h grace window.
    startedAt: z.iso.datetime().optional(),
    // questionId → the learner's answer (an option value, or typed words)
    answers: z.record(z.string().regex(/^\d+$/), z.string().max(300)),
  })
  .strict();

@Controller("reading/lessons")
export class ReadingLessonsController {
  constructor(private readonly visibility: ContentVisibilityService) {}

  @Get()
  async list(): Promise<ReadingLessonSummary[]> {
    // ADM-02: lessons an admin has hidden are not listed.
    const hidden = new Set(await this.visibility.hiddenReadingSlugs());
    return readingLessons().filter((lesson) => !hidden.has(lesson.slug)).map((lesson) => ({
      slug: lesson.slug,
      title: lesson.title,
      passageCount: new Set(lesson.paragraphs.map((paragraph) => paragraph.passageNumber)).size,
      questionCount: lesson.questions.length,
      questionTypes: [...new Set(lesson.questions.map((question) => question.questionType))],
    }));
  }

  @Get(":slug")
  @UseGuards(OptionalUserGuard)
  async get(@Param("slug") slug: string, @Viewer() viewer: AuthenticatedUser | null, @Query("draftStartedAt") draftStartedAt?: string): Promise<ReadingLessonForPractice> {
    const lesson = this.lesson(slug);
    await this.visibility.assertReadable("READING", slug, viewer, parseStartedAt(draftStartedAt));
    return {
      slug: lesson.slug,
      title: lesson.title,
      paragraphs: lesson.paragraphs,
      questions: lesson.questions.map((question) => ({
        id: question.id,
        questionNumber: question.questionNumber,
        passageNumber: question.passageNumber,
        questionType: question.questionType,
        questionText: question.questionText,
        options: question.options,
        groupInstruction: question.groupInstruction,
        groupOptions: question.groupOptions,
      })),
    };
  }

  @Post(":slug/check")
  @HttpCode(200)
  @UseGuards(OptionalUserGuard)
  async check(@Param("slug") slug: string, @Body(new ZodBodyPipe(CheckSchema)) body: z.infer<typeof CheckSchema>, @Viewer() viewer: AuthenticatedUser | null): Promise<ReadingCheckResult> {
    const lesson = this.lesson(slug);
    // Checking reveals the keys, so it follows the same rule as reading the lesson. The grace claim needs a signed-in learner.
    await this.visibility.assertReadable("READING", slug, viewer, viewer ? parseStartedAt(body.startedAt) : undefined);
    // "Choose N letters" groups score in any order: letters are placed on the question whose key they are.
    const answers = canonicalizeMultiSelectAnswers(lesson, new Map(lesson.questions.map((question) => [question.id, body.answers[String(question.id)] ?? ""])));
    const results = lesson.questions.map((question) => {
      const userAnswer = answers.get(question.id) ?? "";
      return {
        questionId: question.id,
        userAnswer,
        correctAnswer: question.correctAnswer,
        isCorrect: isReadingAnswerCorrect(userAnswer, question.correctAnswer),
        explanationVi: question.explanationVi,
        evidenceParagraphId: question.evidenceParagraphId,
        evidenceText: question.evidenceText,
      };
    });
    return { score: results.filter((result) => result.isCorrect).length, maxScore: results.length, results };
  }

  private lesson(slug: string): ReadingLesson {
    const lesson = findReadingLesson(slug);
    if (!lesson) throw new NotFoundException({ code: "LESSON_NOT_FOUND", message: "Lesson not found." });
    return lesson;
  }
}
