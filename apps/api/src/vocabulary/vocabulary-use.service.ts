import { Injectable, NotFoundException } from "@nestjs/common";
import { normalizeListeningAnswer } from "../listening/explanations/listening-explanation.rules";
import { PrismaService } from "../prisma/prisma.service";
import { findReadingLesson, normalizeReadingAnswer } from "../reading/reading-content";
import { findUsedTerms } from "./vocabulary-use.rules";
import { normalizeTerm } from "./vocabulary.service";

const RECENT_ATTEMPTS = 100;
const MAX_MISTAKE_WORDS = 40;
const MAX_TARGETS = 5;

export type MistakeWordResource = {
  term: string;
  meaning: string;
  /** What the word paraphrased, or the explanation's note on it. */
  context: string | null;
  skill: "READING" | "LISTENING";
  lessonId: string;
  lessonTitle: string | null;
  questionNumber: number;
  /** The learner's saved copy, if they already saved the word. */
  savedItemId: string | null;
};

export type PracticeWordResource = {
  id: string;
  term: string;
  status: string;
  difficulty: number;
  reviewCount: number;
  reviewIntervalDays: number | null;
  nextReviewAt: string | null;
  fromMistake: boolean;
};

export type WordUsageResource = {
  /** "ready": the attempt's text was checked. "pending": Speaking transcripts are still being made. "no_text": nothing to check. */
  state: "ready" | "pending" | "no_text";
  used: (PracticeWordResource & { excerpt: string; counted: boolean })[];
};

type ReadingVocabulary = { term?: unknown; meaningInContext?: unknown; paraphraseOf?: unknown };
type ListeningVocabulary = { term?: unknown; meaningVi?: unknown; note?: unknown };

/**
 * VOC-11 — vocabulary that is used, not just listed: the words behind the
 * learner's own wrong answers (from the AI explanations they asked for),
 * the words to try in the next essay or answer, and which saved words they
 * really used in a given essay or Speaking session.
 */
@Injectable()
export class VocabularyUseService {
  constructor(private readonly prisma: PrismaService) {}

  /** Words the explanations of the learner's wrong answers pointed at, newest first. */
  async fromMistakes(userId: string): Promise<MistakeWordResource[]> {
    const attempts = await this.prisma.attempt.findMany({
      where: { userId, status: "SUBMITTED", skill: { in: ["READING", "LISTENING"] } },
      orderBy: { submittedAt: "desc" },
      take: RECENT_ATTEMPTS,
      select: {
        skill: true,
        lessonId: true,
        responses: { where: { isCorrect: false }, select: { questionId: true, questionNumber: true, userAnswer: true } },
      },
    });

    // One wrong answer = one explanation identity (skill, content, question, normalised answer).
    const wrong: { skill: "READING" | "LISTENING"; slug: string; lessonId: string; question: number; answerKey: string }[] = [];
    for (const attempt of attempts) {
      for (const response of attempt.responses) {
        const reading = attempt.skill === "READING";
        const question = reading ? response.questionId : response.questionNumber;
        if (question === null) continue;
        wrong.push({
          skill: attempt.skill as "READING" | "LISTENING",
          slug: reading ? attempt.lessonId : attempt.lessonId.split(":section-")[0],
          lessonId: attempt.lessonId,
          question,
          answerKey: reading ? normalizeReadingAnswer(response.userAnswer) : normalizeListeningAnswer(response.userAnswer),
        });
      }
    }
    if (wrong.length === 0) return [];

    const explanations = await this.prisma.answerExplanation.findMany({
      where: {
        status: "COMPLETED",
        OR: wrong.map((entry) => ({ skill: entry.skill, contentSlug: entry.slug, questionNumber: entry.question, answerKey: entry.answerKey })),
      },
      orderBy: { completedAt: "desc" },
      select: { skill: true, contentSlug: true, questionNumber: true, result: true },
    });

    const listeningTitles = new Map(
      (
        await this.prisma.listeningTest.findMany({
          where: { slug: { in: [...new Set(explanations.filter((row) => row.skill === "LISTENING").map((row) => row.contentSlug))] } },
          select: { slug: true, title: true },
        })
      ).map((test) => [test.slug, test.title]),
    );

    const words = new Map<string, Omit<MistakeWordResource, "savedItemId">>();
    for (const row of explanations) {
      const result = row.result as { vocabulary?: (ReadingVocabulary & ListeningVocabulary)[] } | null;
      for (const entry of result?.vocabulary ?? []) {
        if (typeof entry.term !== "string" || !entry.term.trim()) continue;
        const key = normalizeTerm(entry.term);
        if (words.has(key)) continue;
        const reading = row.skill === "READING";
        const meaning = reading ? entry.meaningInContext : entry.meaningVi;
        const context = reading ? entry.paraphraseOf : entry.note;
        words.set(key, {
          term: entry.term.trim(),
          meaning: typeof meaning === "string" ? meaning : "",
          context: typeof context === "string" && context.trim() ? context : null,
          skill: row.skill as "READING" | "LISTENING",
          lessonId: row.contentSlug,
          lessonTitle: reading ? (findReadingLesson(row.contentSlug)?.title ?? null) : (listeningTitles.get(row.contentSlug) ?? null),
          questionNumber: row.questionNumber,
        });
        if (words.size >= MAX_MISTAKE_WORDS) break;
      }
      if (words.size >= MAX_MISTAKE_WORDS) break;
    }

    const saved = await this.prisma.savedVocabularyItem.findMany({
      where: { userId, vocabularyItem: { normalizedTerm: { in: [...words.keys()] } } },
      select: { id: true, vocabularyItem: { select: { normalizedTerm: true } } },
    });
    const savedByTerm = new Map(saved.map((row) => [row.vocabularyItem.normalizedTerm, row.id]));
    return [...words.entries()].map(([key, word]) => ({ ...word, savedItemId: savedByTerm.get(key) ?? null }));
  }

  /** Words to try in the next essay or answer: still being learned, mistakes first, most due first. */
  async targets(userId: string): Promise<PracticeWordResource[]> {
    const rows = await this.prisma.savedVocabularyItem.findMany({
      where: { userId, status: { in: ["NEW", "LEARNING"] } },
      orderBy: [{ nextReviewAt: { sort: "asc", nulls: "first" } }, { savedAt: "desc" }],
      take: 50,
      select: practiceSelect,
    });
    return rows
      .map(toPractice)
      .sort((a, b) => Number(b.fromMistake) - Number(a.fromMistake))
      .slice(0, MAX_TARGETS);
  }

  /** Which of the learner's saved words their own essay or spoken answers in this attempt contain. */
  async usage(userId: string, attemptId: string): Promise<WordUsageResource> {
    const attempt = await this.prisma.attempt.findFirst({
      where: { id: attemptId, userId, status: "SUBMITTED", skill: { in: ["WRITING", "SPEAKING"] } },
      select: {
        skill: true,
        responses: { where: { responseType: "ESSAY" }, select: { userAnswer: true } },
        speakingRecordings: { select: { pronunciation: { select: { status: true, transcript: true } } } },
      },
    });
    if (!attempt) throw new NotFoundException({ code: "ATTEMPT_NOT_FOUND", message: "Attempt not found." });

    let text: string;
    if (attempt.skill === "WRITING") {
      text = attempt.responses.map((response) => response.userAnswer).join("\n");
    } else {
      const pronunciations = attempt.speakingRecordings.map((recording) => recording.pronunciation);
      if (pronunciations.some((entry) => entry && (entry.status === "PENDING" || entry.status === "PROCESSING"))) return { state: "pending", used: [] };
      text = pronunciations.map((entry) => (entry?.status === "COMPLETED" ? (entry.transcript ?? "") : "")).join("\n");
    }
    if (!text.trim()) return { state: "no_text", used: [] };

    const saved = await this.prisma.savedVocabularyItem.findMany({
      where: { userId, status: { not: "HIDDEN" } },
      select: { ...practiceSelect, reviewLogs: { where: { mode: "PRODUCTION", contextRef: attemptId }, select: { id: true }, take: 1 } },
    });
    const byTerm = new Map(saved.map((row) => [row.vocabularyItem.term.toLowerCase(), row]));
    const found = findUsedTerms(text, saved.map((row) => row.vocabularyItem.term));
    return {
      state: "ready",
      used: found.flatMap((entry) => {
        const row = byTerm.get(entry.term.toLowerCase());
        return row ? [{ ...toPractice(row), excerpt: entry.excerpt, counted: row.reviewLogs.length > 0 }] : [];
      }),
    };
  }
}

const practiceSelect = {
  id: true,
  status: true,
  difficulty: true,
  reviewCount: true,
  reviewIntervalDays: true,
  nextReviewAt: true,
  vocabularyItem: { select: { term: true } },
  provenance: { where: { sourceKind: "MISTAKE_EXPLANATION" as const }, select: { id: true }, take: 1 },
};

function toPractice(row: {
  id: string;
  status: string;
  difficulty: number;
  reviewCount: number;
  reviewIntervalDays: number | null;
  nextReviewAt: Date | null;
  vocabularyItem: { term: string };
  provenance: { id: string }[];
}): PracticeWordResource {
  return {
    id: row.id,
    term: row.vocabularyItem.term,
    status: row.status,
    difficulty: row.difficulty,
    reviewCount: row.reviewCount,
    reviewIntervalDays: row.reviewIntervalDays,
    nextReviewAt: row.nextReviewAt?.toISOString() ?? null,
    fromMistake: row.provenance.length > 0,
  };
}
