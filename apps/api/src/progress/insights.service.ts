import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { readingLessons } from "../reading/reading-content";
import { buildMistakeProfile, type AssessedEssay, type MistakeProfile, type ObjectiveAnswer, type SpokenSession } from "./insights.rules";

/** How much recent work the profile reads — recent habits, not ancient ones. */
const RECENT_OBJECTIVE_ATTEMPTS = 100;
const RECENT_ESSAYS = 50;
const RECENT_SPEAKING_SESSIONS = 50;

type LanguageCorrection = { type?: unknown; issue?: unknown; original?: unknown; correction?: unknown };

/**
 * PROG-03 — loads what each skill already stored about the learner's own
 * submitted work and hands it to the pure rules in insights.rules.ts. Reads
 * only; nothing is computed by AI here.
 */
@Injectable()
export class InsightsService {
  constructor(private readonly prisma: PrismaService) {}

  async getMistakeProfile(userId: string): Promise<MistakeProfile> {
    const [answers, essays, sessions] = await Promise.all([this.objectiveAnswers(userId), this.assessedEssays(userId), this.spokenSessions(userId)]);
    return buildMistakeProfile({ answers, essays, sessions });
  }

  private async objectiveAnswers(userId: string): Promise<ObjectiveAnswer[]> {
    const attempts = await this.prisma.attempt.findMany({
      where: { userId, status: "SUBMITTED", skill: { in: ["READING", "LISTENING"] } },
      orderBy: { submittedAt: "desc" },
      take: RECENT_OBJECTIVE_ATTEMPTS,
      select: {
        skill: true,
        lessonId: true,
        responses: { select: { questionId: true, questionNumber: true, userAnswer: true, correctAnswerSnapshot: true, isCorrect: true } },
      },
    });

    // Reading: the question type is in the exported lesson content.
    const readingTypes = new Map<string, string>();
    for (const lesson of readingLessons()) {
      for (const question of lesson.questions) readingTypes.set(`${lesson.slug}#${question.id}`, question.questionType);
    }

    // Listening: by test slug + question number (a section practice's lessonId is "slug:section-n").
    const listeningSlugs = [...new Set(attempts.filter((attempt) => attempt.skill === "LISTENING").map((attempt) => slugOf(attempt.lessonId)))];
    const listeningQuestions = listeningSlugs.length
      ? await this.prisma.listeningQuestion.findMany({
          where: { section: { test: { slug: { in: listeningSlugs } } } },
          select: { questionNumber: true, questionType: true, section: { select: { test: { select: { slug: true } } } } },
        })
      : [];
    const listeningTypes = new Map(listeningQuestions.map((question) => [`${question.section.test.slug}#${question.questionNumber}`, question.questionType as string]));

    const answers: ObjectiveAnswer[] = [];
    for (const attempt of attempts) {
      for (const response of attempt.responses) {
        if (response.isCorrect === null) continue;
        const type =
          attempt.skill === "READING"
            ? readingTypes.get(`${attempt.lessonId}#${response.questionId}`)
            : listeningTypes.get(`${slugOf(attempt.lessonId)}#${response.questionNumber}`);
        if (!type) continue; // content no longer exists: cannot say what kind of question it was
        answers.push({
          skill: attempt.skill as "READING" | "LISTENING",
          type,
          correct: response.isCorrect,
          expected: response.correctAnswerSnapshot ?? undefined,
          chosen: response.userAnswer,
        });
      }
    }
    return answers;
  }

  private async assessedEssays(userId: string): Promise<AssessedEssay[]> {
    const rows = await this.prisma.writingAssessment.findMany({
      where: { userId, status: "COMPLETED" },
      orderBy: { createdAt: "desc" },
      take: RECENT_ESSAYS,
      select: { attemptId: true, taskBand: true, coherenceBand: true, lexicalBand: true, grammarBand: true, result: true },
    });
    // One assessment per essay: the newest, if an essay was assessed again.
    const seen = new Set<string>();
    return rows
      .filter((row) => (seen.has(row.attemptId) ? false : (seen.add(row.attemptId), true)))
      .map((row) => {
        const corrections = ((row.result as { languageCorrections?: LanguageCorrection[] } | null)?.languageCorrections ?? []).filter(
          (correction): correction is { type: string; issue: string; original: string; correction: string } =>
            typeof correction.type === "string" && typeof correction.issue === "string" && typeof correction.original === "string" && typeof correction.correction === "string",
        );
        return { bands: { task: row.taskBand, coherence: row.coherenceBand, lexical: row.lexicalBand, grammar: row.grammarBand }, corrections };
      });
  }

  private async spokenSessions(userId: string): Promise<SpokenSession[]> {
    const attempts = await this.prisma.attempt.findMany({
      where: { userId, status: "SUBMITTED", skill: "SPEAKING" },
      orderBy: { submittedAt: "desc" },
      take: RECENT_SPEAKING_SESSIONS,
      select: {
        speakingAssessments: {
          where: { assessor: "AI", status: "COMPLETED" },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { fluencyCoherence: true, lexicalResource: true, grammaticalRange: true },
        },
        speakingRecordings: {
          select: { pronunciation: { select: { status: true, words: { select: { word: true, status: true } } } } },
        },
      },
    });
    return attempts.map((attempt) => {
      const assessment = attempt.speakingAssessments[0];
      return {
        bands: assessment ? { fluency: assessment.fluencyCoherence, lexical: assessment.lexicalResource, grammar: assessment.grammaticalRange } : null,
        words: attempt.speakingRecordings.flatMap((recording) => (recording.pronunciation?.status === "COMPLETED" ? recording.pronunciation.words : [])),
      };
    });
  }
}

function slugOf(lessonId: string): string {
  return lessonId.split(":section-")[0];
}
