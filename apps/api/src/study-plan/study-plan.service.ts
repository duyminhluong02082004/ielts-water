import { Injectable } from "@nestjs/common";
import { ContentVisibilityService } from "../content-visibility/content-visibility.service";
import { PLACEMENT_CONFIG } from "../placement/placement.config";
import { PlacementService } from "../placement/placement.service";
import { PrismaService } from "../prisma/prisma.service";
import { dayKey } from "../progress/progress-rules";
import { InsightsService } from "../progress/insights.service";
import { readingLessons } from "../reading/reading-content";
import { milestonesFor, sittingRepresentatives } from "./band-progress.rules";
import {
  buildStudyPlan,
  weekStartOf,
  type ListeningCandidate,
  type PlanBaseline,
  type ReadingCandidate,
  type WeekAttempt,
} from "./study-plan.rules";
import type { PlanSkill, StudyPlanQuery, StudyPlanResource } from "./study-plan.schema";

const DAY_MS = 86_400_000;

/**
 * PLAN-02 — loads what the plan reads (goal, entry test, mistake profile, this week's attempts, what
 * content exists) and hands it to the pure rules in study-plan.rules.ts. Computed on every request:
 * nothing is stored, so there is no plan to go stale when the learner changes their goal.
 */
@Injectable()
export class StudyPlanService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly placement: PlacementService,
    private readonly insights: InsightsService,
    private readonly visibility: ContentVisibilityService,
  ) {}

  async getPlan(userId: string, role: string, query: StudyPlanQuery, now: Date = new Date()): Promise<StudyPlanResource> {
    const summary = await this.placement.getSummary(userId, role);
    const base = { goal: summary.goal, now, timeZone: query.tz };

    if (!summary.goal) {
      return buildStudyPlan({ ...base, baseline: null, insights: { reading: [], listening: [] }, attempts: [], reading: [], excludedReading: new Set(), listening: [], attemptedReading: new Set(), attemptedListening: new Set() });
    }

    const weekStart = weekStartOf(dayKey(now, query.tz));
    // A day of margin each side of the zone offset: the rules decide by the learner's own calendar day.
    const since = new Date(Date.parse(`${weekStart}T00:00:00.000Z`) - 2 * DAY_MS);

    const [profile, weekRows, everAttempted, hiddenReading, sections, placementRows] = await Promise.all([
      this.insights.getMistakeProfile(userId),
      this.prisma.attempt.findMany({
        where: { userId, status: "SUBMITTED", submittedAt: { gte: since } },
        select: { skill: true, lessonId: true, submittedAt: true, score: true, maxScore: true, responses: { select: { questionId: true, questionNumber: true, isCorrect: true } } },
      }),
      this.prisma.attempt.findMany({
        where: { userId, status: "SUBMITTED", skill: { in: ["READING", "LISTENING"] } },
        select: { skill: true, lessonId: true },
        distinct: ["skill", "lessonId"],
      }),
      this.visibility.hiddenReadingSlugs(),
      this.prisma.listeningSection.findMany({
        where: { test: { status: "PUBLISHED" } },
        select: { sectionNumber: true, test: { select: { slug: true, title: true } }, questions: { select: { questionType: true } } },
      }),
      this.prisma.placementResult.findMany({ where: { userId }, select: { takenAt: true, overallBand: true, readingBand: true, listeningBand: true } }),
    ]);

    const typeOf = await this.insights.resolveObjectiveTypes(weekRows);
    const attempts: WeekAttempt[] = weekRows.flatMap((row) => {
      if (!row.submittedAt) return [];
      const types = new Set<string>();
      for (const response of row.responses) {
        if (response.isCorrect === null) continue; // only graded answers say what the learner practised
        const type = typeOf(row, response);
        if (type) types.add(type);
      }
      return [{ skill: row.skill as PlanSkill, lessonId: row.lessonId, submittedAt: row.submittedAt, types: [...types], score: row.score, maxScore: row.maxScore }];
    });

    const latest = summary.latestPlacement;
    const baseline: PlanBaseline | null = latest
      ? { overallBand: latest.overallBand, readingBand: latest.reading.band, listeningBand: latest.listening.band, takenAt: new Date(latest.takenAt), byType: latest.byType }
      : null;

    // PLAN-04: the weekly band path (first sitting to the goal), shared with the progress page.
    const reps = sittingRepresentatives(
      placementRows.map((row) => ({ takenAt: row.takenAt, overallBand: row.overallBand.toNumber(), readingBand: row.readingBand.toNumber(), listeningBand: row.listeningBand.toNumber() })),
      PLACEMENT_CONFIG.redoWindowHours,
    );
    const milestones = milestonesFor({
      goal: summary.goal,
      baseline: reps.length ? { takenAt: reps[0].takenAt, overallBand: reps[0].overallBand } : null,
      currentBand: reps.length ? reps[reps.length - 1].overallBand : null,
      timeZone: query.tz,
      today: dayKey(now, query.tz),
    });

    const reading: ReadingCandidate[] = readingLessons().map((lesson) => ({
      slug: lesson.slug,
      title: lesson.title,
      questions: lesson.questions.length,
      passages: new Set(lesson.paragraphs.map((paragraph) => paragraph.passageNumber)).size,
      types: countTypes(lesson.questions.map((question) => question.questionType)),
    }));

    const placementSection = PLACEMENT_CONFIG.listening;
    const listening: ListeningCandidate[] = sections
      // The entry test's own section is not a "next step" for someone who has just sat it.
      .filter((section) => !(section.test.slug === placementSection.testSlug && section.sectionNumber === placementSection.sectionNumber))
      .map((section) => ({ slug: section.test.slug, title: section.test.title, sectionNumber: section.sectionNumber, types: countTypes(section.questions.map((question) => question.questionType as string)) }));

    return buildStudyPlan({
      ...base,
      baseline,
      insights: { reading: profile.reading.byType, listening: profile.listening.byType },
      attempts,
      milestones,
      reading,
      excludedReading: new Set([...hiddenReading, PLACEMENT_CONFIG.reading.lessonSlug]),
      listening,
      attemptedReading: new Set(everAttempted.filter((row) => row.skill === "READING").map((row) => row.lessonId)),
      attemptedListening: new Set(everAttempted.filter((row) => row.skill === "LISTENING").map((row) => row.lessonId)),
    });
  }
}

function countTypes(types: string[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const type of types) counts[type] = (counts[type] ?? 0) + 1;
  return counts;
}

