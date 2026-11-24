import { Body, Controller, Get, HttpCode, NotFoundException, Param, Post } from "@nestjs/common";
import { z } from "zod";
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
    // questionId → the learner's answer (an option value, or typed words)
    answers: z.record(z.string().regex(/^\d+$/), z.string().max(300)),
  })
  .strict();

@Controller("reading/lessons")
export class ReadingLessonsController {
  @Get()
  list(): ReadingLessonSummary[] {
    return readingLessons().map((lesson) => ({
      slug: lesson.slug,
      title: lesson.title,
      passageCount: new Set(lesson.paragraphs.map((paragraph) => paragraph.passageNumber)).size,
      questionCount: lesson.questions.length,
      questionTypes: [...new Set(lesson.questions.map((question) => question.questionType))],
    }));
  }

  @Get(":slug")
  get(@Param("slug") slug: string): ReadingLessonForPractice {
    const lesson = this.lesson(slug);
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
  check(@Param("slug") slug: string, @Body(new ZodBodyPipe(CheckSchema)) body: z.infer<typeof CheckSchema>): ReadingCheckResult {
    const lesson = this.lesson(slug);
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
