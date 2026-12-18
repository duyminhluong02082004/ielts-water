import { Injectable } from "@nestjs/common";
import { PLACEMENT_CONFIG } from "../placement/placement.config";
import { isCooldownExempt, retakeStatus } from "../placement/placement.rules";
import { PlacementService } from "../placement/placement.service";
import { PrismaService } from "../prisma/prisma.service";
import { dayKey } from "../progress/progress-rules";
import { readingLessons } from "../reading/reading-content";
import { buildBandProgress, DAILY_DAYS, type DailyAttempt, type FullTestAttempt, type ReadingLessonFacts } from "./band-progress.rules";
import type { BandProgressQuery, BandProgressResource } from "./study-plan.schema";

const MAX_ATTEMPTS_READ = 200;
const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length;

/** Reading lessons as the eligibility rule sees them. Static content, so computed once. */
let lessonFacts: ReadingLessonFacts[] | null = null;
function readingLessonFacts(): ReadingLessonFacts[] {
  // Admin-hidden lessons are included on purpose: this is the learner's own history, so a full test they already took
  // keeps counting after a lesson is hidden from the catalogue.
  lessonFacts ??= readingLessons().map((lesson) => {
    const wordsByPassage = new Map<number, number>();
    for (const paragraph of lesson.paragraphs) wordsByPassage.set(paragraph.passageNumber, (wordsByPassage.get(paragraph.passageNumber) ?? 0) + wordCount(paragraph.text));
    const counts = [...wordsByPassage.values()];
    return { slug: lesson.slug, title: lesson.title, questions: lesson.questions.length, passages: counts.length, types: {}, minPassageWords: counts.length ? Math.min(...counts) : 0 };
  });
  return lessonFacts;
}

/**
 * PLAN-03 — loads the learner's entry-test sittings and full-length test attempts and hands them to the pure
 * rules in band-progress.rules.ts. Computed on every request; nothing is stored.
 */
@Injectable()
export class BandProgressService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly placement: PlacementService,
  ) {}

  async getBandProgress(userId: string, role: string, query: BandProgressQuery, now: Date = new Date()): Promise<BandProgressResource> {
    const [goal, resultRows, readingRows, listeningRows, listeningTests, dailyAttempts] = await Promise.all([
      this.placement.getGoal(userId),
      this.prisma.placementResult.findMany({
        where: { userId },
        orderBy: [{ takenAt: "asc" }, { id: "asc" }],
        select: { takenAt: true, overallBand: true, readingBand: true, listeningBand: true },
      }),
      this.attempts(userId, "READING"),
      this.attempts(userId, "LISTENING"),
      this.prisma.listeningTest.findMany({ where: { status: "PUBLISHED" }, select: { slug: true, title: true } }),
      this.dailyAttempts(userId, now),
    ]);

    const results = resultRows.map((row) => ({
      takenAt: row.takenAt,
      overallBand: row.overallBand.toNumber(),
      readingBand: row.readingBand.toNumber(),
      listeningBand: row.listeningBand.toNumber(),
    }));
    const { retakeCooldownDays, redoWindowHours } = PLACEMENT_CONFIG;
    const retake = isCooldownExempt(role) ? { availableNow: true, nextAvailableAt: null } : retakeStatus(results.map((row) => row.takenAt), now, retakeCooldownDays, redoWindowHours);

    return buildBandProgress({
      goal: goal ? { targetBand: goal.targetBand, examDate: goal.examDate, weeklyHours: goal.weeklyHours } : null,
      results,
      readingAttempts: readingRows,
      listeningAttempts: listeningRows,
      readingLessons: readingLessonFacts(),
      listeningTests: new Map(listeningTests.map((test) => [test.slug, test.title])),
      dailyAttempts,
      timeZone: query.tz,
      today: dayKey(now, query.tz),
      retake,
      redoWindowHours,
      cooldownDays: retakeCooldownDays,
    });
  }

  private async attempts(userId: string, skill: "READING" | "LISTENING"): Promise<FullTestAttempt[]> {
    const rows = await this.prisma.attempt.findMany({
      where: { userId, skill, status: "SUBMITTED", score: { not: null }, maxScore: { not: null } },
      orderBy: { submittedAt: "desc" },
      take: MAX_ATTEMPTS_READ,
      select: { lessonId: true, score: true, maxScore: true, submittedAt: true },
    });
    return rows.flatMap((row) => (row.submittedAt ? [{ lessonId: row.lessonId, score: row.score, maxScore: row.maxScore, submittedAt: row.submittedAt }] : []));
  }

  /** PLAN-04: one query for the daily accuracy series (all submitted Reading/Listening attempts with a score, last 30 days plus a margin for the zone offset). */
  private async dailyAttempts(userId: string, now: Date): Promise<DailyAttempt[]> {
    const since = new Date(now.getTime() - (DAILY_DAYS + 2) * 86_400_000);
    const rows = await this.prisma.attempt.findMany({
      where: { userId, skill: { in: ["READING", "LISTENING"] }, status: "SUBMITTED", score: { not: null }, maxScore: { not: null }, submittedAt: { gte: since } },
      select: { skill: true, score: true, maxScore: true, submittedAt: true },
    });
    return rows.flatMap((row) => (row.submittedAt ? [{ skill: row.skill as "READING" | "LISTENING", score: row.score, maxScore: row.maxScore, submittedAt: row.submittedAt }] : []));
  }
}
