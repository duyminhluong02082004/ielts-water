/**
 * PLAN-02 — the weekly study plan, as pure rules. No database, no Nest, no AI:
 * the same goal, placement, mistake profile and this week's attempts always
 * give the same plan, and every number in it can be traced to one of them.
 *
 * Everything the learner is told (hours, bands) is an estimate and the web
 * says so. The constants below are the whole policy; study-plan.e2e-spec.ts
 * pins each rule.
 */

import { ACADEMIC_READING_BAND_TABLE, LISTENING_BAND_TABLE, gapToTarget } from "../placement/placement.rules";
import { dayKey, shiftDay } from "../progress/progress-rules";
import type { MilestonePoint, PlanItemResource, PlanPhase, PlanSkill, StudyPlanResource } from "./study-plan.schema";

/** Rough effort for half a band, a common rule of thumb. An estimate, never a promise. */
export const HOURS_PER_HALF_BAND = 100;
export const MAX_SUGGESTED_WEEKLY_HOURS = 40;
/** From this many weeks to the exam (inclusive) the plan switches from BUILD to SPRINT. */
export const SPRINT_WEEKS = 4;
/** A full Reading test is only planned when the learner has at least this many weekly hours. */
export const FULL_TEST_MIN_WEEKLY_HOURS = 3;
export const FULL_TEST_MINUTES = 60;
export const PLACEMENT_MINUTES = 30;

/** A question type is not "weak" in the plan unless it is below this placement accuracy. */
export const PLACEMENT_WEAK_ACCURACY = 0.6;
export const PLACEMENT_MIN_ANSWERS = 3;
export const MAX_READING_TYPES = 2;
export const MAX_LISTENING_TYPES = 1;

/** Share of the weekly budget per skill, in percent points. */
export const DEFAULT_SPLIT: Record<PlanSkill, number> = { READING: 30, LISTENING: 30, WRITING: 20, SPEAKING: 20 };
export const MAINTAIN_SPLIT: Record<PlanSkill, number> = { READING: 25, LISTENING: 25, WRITING: 25, SPEAKING: 25 };
export const REBALANCE_POINTS = { moderate: 10, large: 15 } as const;
export const REBALANCE_MODERATE_FROM = 0.5;
export const REBALANCE_LARGE_FROM = 1;

/** Minutes of one session, and the most sessions of that skill planned in a week. */
export const SESSION_MINUTES: Record<PlanSkill, number> = { READING: 20, LISTENING: 15, WRITING: 45, SPEAKING: 15 };
export const MAX_SESSIONS: Record<PlanSkill, number> = { READING: 6, LISTENING: 6, WRITING: 3, SPEAKING: 5 };

const SKILL_ORDER: PlanSkill[] = ["READING", "LISTENING", "WRITING", "SPEAKING"];
const SKILL_HREF: Record<PlanSkill, string> = { READING: "/reading", LISTENING: "/listening", WRITING: "/writing", SPEAKING: "/speaking" };
const DAY_MS = 86_400_000;

// --- inputs ----------------------------------------------------------------------

export type PlanGoal = { targetBand: number; examDate: string | null; weeklyHours: number };

export type PlanBaseline = {
  overallBand: number;
  readingBand: number;
  listeningBand: number;
  takenAt: Date;
  byType: { skill: "READING" | "LISTENING"; questionType: string; correct: number; total: number }[];
};

/** The slice of the mistake profile (insights.rules) the plan reads. */
export type InsightTypes = { type: string; answered: number; correct: number; accuracy: number; judged: boolean; weak: boolean };

export type WeekAttempt = {
  skill: PlanSkill;
  lessonId: string;
  submittedAt: Date;
  /** Distinct question types the attempt has a graded answer for (Reading and Listening only). */
  types: string[];
  /** PLAN-04: the stored raw score and its maximum; absent or null when the attempt has none. */
  score?: number | null;
  maxScore?: number | null;
};

export type ReadingCandidate = { slug: string; title: string; questions: number; passages: number; types: Record<string, number> };
export type ListeningCandidate = { slug: string; title: string; sectionNumber: number; types: Record<string, number> };

export type PlanInput = {
  goal: PlanGoal | null;
  baseline: PlanBaseline | null;
  insights: { reading: InsightTypes[]; listening: InsightTypes[] };
  attempts: WeekAttempt[];
  now: Date;
  timeZone: string;
  reading: ReadingCandidate[];
  /** Hidden by an admin, plus the entry-test lesson: never linked from a plan. */
  excludedReading: ReadonlySet<string>;
  listening: ListeningCandidate[];
  /** Every Reading lessonId and Listening lessonId ("slug" or "slug:section-n") the learner has submitted, ever. */
  attemptedReading: ReadonlySet<string>;
  attemptedListening: ReadonlySet<string>;
  /** PLAN-04: the weekly band path (band-progress.rules `milestonesFor`); empty or absent when there is none. */
  milestones?: readonly MilestonePoint[];
};

// --- calendar --------------------------------------------------------------------

/** The Monday on or before `day` (YYYY-MM-DD). Weeks run Monday to Sunday. */
export function weekStartOf(day: string): string {
  const [year, month, date] = day.split("-").map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, date)).getUTCDay(); // 0 = Sunday
  return shiftDay(day, -((weekday + 6) % 7));
}

export function daysBetween(from: string, to: string): number {
  const utc = (day: string) => {
    const [year, month, date] = day.split("-").map(Number);
    return Date.UTC(year, month - 1, date);
  };
  return Math.round((utc(to) - utc(from)) / DAY_MS);
}

export const weeksUntil = (examDate: string, today: string): number => Math.max(1, Math.ceil(daysBetween(today, examDate) / 7));

/**
 * Whole weeks to the exam (at least one), or null when there is no exam date or it has already passed: a past
 * date is "no exam date", never "one week left" (PLAN-03; the plan and the progress ETA both read it).
 */
export function weeksLeftUntilExam(examDate: string | null, today: string): number | null {
  if (!examDate || daysBetween(today, examDate) < 0) return null;
  return weeksUntil(examDate, today);
}

// --- pace ------------------------------------------------------------------------

export function phaseOf(gap: number | null, weeksLeft: number | null): PlanPhase {
  if (gap === null) return "NO_BASELINE";
  if (gap <= 0) return "MAINTAIN";
  return weeksLeft !== null && weeksLeft <= SPRINT_WEEKS ? "SPRINT" : "BUILD";
}

/** Hours a week the gap needs to close by the exam, clamped to what a week can hold. */
export function suggestedWeeklyHours(gap: number, weeksLeft: number): number {
  const raw = Math.ceil(((gap / 0.5) * HOURS_PER_HALF_BAND) / weeksLeft);
  return Math.min(MAX_SUGGESTED_WEEKLY_HOURS, Math.max(1, raw));
}

// --- PLAN-04: target score per exercise and weekly milestones -----------------------

export const MAX_MILESTONES = 104;
const MILESTONE_EPSILON = 1e-9;
const round1 = (value: number) => Math.round(value * 10) / 10;

/** Round a band UP to the next half band (6.2 -> 6.5, 6.5 -> 6.5). */
export const ceilToHalfBand = (band: number): number => Math.ceil(band * 2 - MILESTONE_EPSILON) / 2;

/**
 * Share of a 40-question paper the learner must answer correctly to reach `band` on the published conversion
 * table: the minimum raw score of the smallest table band at or above `band` (rounded up to a half band), over 40.
 * Above the top row it is the top row (39/40); below the lowest row it is the lowest row. An estimate.
 */
export function requiredAccuracy(skill: "READING" | "LISTENING", band: number): number {
  const table = skill === "READING" ? ACADEMIC_READING_BAND_TABLE : LISTENING_BAND_TABLE;
  const wanted = ceilToHalfBand(band);
  const reachable = table.filter(([, rowBand]) => rowBand >= wanted); // highest first, so the last is the smallest band >= wanted
  const [minRaw] = reachable.length > 0 ? reachable[reachable.length - 1] : table[0];
  return Math.round((minRaw / 40) * 1000) / 1000;
}

/**
 * A straight path from the entry-test baseline to the target at `endDate`: one point per week (the Monday of each
 * week from the baseline's week, while it is before endDate) and a last point at endDate with the target. Bands are
 * rounded to 0.1. Empty when the baseline already meets the target or endDate is not after the baseline date.
 * At most MAX_MILESTONES points: a longer path is cut (the end point is then not included).
 */
export function buildMilestones(input: { baselineBand: number; baselineDate: string; targetBand: number; endDate: string }): MilestonePoint[] {
  const { baselineBand, baselineDate, targetBand, endDate } = input;
  const total = daysBetween(baselineDate, endDate);
  if (baselineBand >= targetBand || total <= 0) return [];
  const points: MilestonePoint[] = [];
  for (let week = weekStartOf(baselineDate); week < endDate && points.length < MAX_MILESTONES; week = shiftDay(week, 7)) {
    const elapsed = Math.min(Math.max(daysBetween(baselineDate, week), 0), total);
    points.push({ weekStart: week, band: round1(baselineBand + ((targetBand - baselineBand) * elapsed) / total) });
  }
  if (points.length < MAX_MILESTONES) points.push({ weekStart: endDate, band: round1(targetBand) });
  return points;
}

/** The point for the week starting `weekStart` and how many weeks the path has, or null when that week is not on it. */
export function milestoneForWeek(points: readonly MilestonePoint[], targetBand: number, weekStart: string): { weekIndex: number; totalWeeks: number; band: number } | null {
  if (points.length === 0) return null;
  // The path ends with the target at the end date (not a week of its own); a capped path has no such point.
  const complete = points[points.length - 1].band >= round1(targetBand) - MILESTONE_EPSILON;
  const totalWeeks = complete ? points.length - 1 : points.length;
  const index = points.findIndex((point, position) => position < totalWeeks && point.weekStart === weekStart);
  return index < 0 ? null : { weekIndex: index + 1, totalWeeks, band: points[index].band };
}

// --- the split -------------------------------------------------------------------

export function skillShares(phase: PlanPhase, baseline: PlanBaseline | null): Record<PlanSkill, number> {
  if (phase === "MAINTAIN") return { ...MAINTAIN_SPLIT };
  const shares = { ...DEFAULT_SPLIT };
  if (!baseline) return shares;
  const difference = Math.abs(baseline.readingBand - baseline.listeningBand);
  if (difference < REBALANCE_MODERATE_FROM) return shares;
  const points = difference >= REBALANCE_LARGE_FROM ? REBALANCE_POINTS.large : REBALANCE_POINTS.moderate;
  // Move points from the stronger of the two tested skills to the weaker.
  const [weaker, stronger] = baseline.readingBand < baseline.listeningBand ? (["READING", "LISTENING"] as const) : (["LISTENING", "READING"] as const);
  shares[weaker] += points;
  shares[stronger] -= points;
  return shares;
}


/** Sessions per skill from a minute budget and the shares; zero-session skills are dropped, but Reading is never left out entirely. */
export function sessionCounts(budgetMinutes: number, shares: Record<PlanSkill, number>): Record<PlanSkill, number> {
  const counts = {} as Record<PlanSkill, number>;
  for (const skill of SKILL_ORDER) {
    const minutes = (budgetMinutes * shares[skill]) / 100;
    counts[skill] = Math.min(MAX_SESSIONS[skill], Math.max(0, Math.round(minutes / SESSION_MINUTES[skill])));
  }
  if (SKILL_ORDER.every((skill) => counts[skill] === 0)) counts.READING = 1;
  return counts;
}

// --- weak question types ---------------------------------------------------------

export type WeakType = { type: string; source: "INSIGHTS" | "PLACEMENT"; correct: number; answered: number; accuracy: number };

const round3 = (value: number) => Math.round(value * 1000) / 1000;
const NO_TARGET = { targetAccuracy: null, targetBand: null, bestAccuracy: null, metTarget: null } as const;

export function weakTypesFor(skill: "READING" | "LISTENING", insights: InsightTypes[], baseline: PlanBaseline | null): WeakType[] {
  const max = skill === "READING" ? MAX_READING_TYPES : MAX_LISTENING_TYPES;
  const judged = insights.filter((row) => row.judged);
  if (judged.length > 0) {
    // Judged, but nothing weak: the learner is doing fine here, so no type item.
    return judged
      .filter((row) => row.weak)
      .sort((a, b) => a.accuracy - b.accuracy || b.answered - a.answered || a.type.localeCompare(b.type))
      .slice(0, max)
      .map((row) => ({ type: row.type, source: "INSIGHTS", correct: row.correct, answered: row.answered, accuracy: row.accuracy }));
  }
  if (!baseline) return [];
  return baseline.byType
    .filter((row) => row.skill === skill && row.total >= PLACEMENT_MIN_ANSWERS && row.correct / row.total < PLACEMENT_WEAK_ACCURACY)
    .map((row) => ({ type: row.questionType, source: "PLACEMENT" as const, correct: row.correct, answered: row.total, accuracy: round3(row.correct / row.total) }))
    .sort((a, b) => a.accuracy - b.accuracy || a.type.localeCompare(b.type))
    .slice(0, 1);
}

/** Splits `sessions` over `count` types: one gets all, two get ceil and floor. */
export function splitSessions(sessions: number, count: number): number[] {
  if (count <= 1) return [sessions];
  return [Math.ceil(sessions / 2), Math.floor(sessions / 2)];
}

// --- pickers ---------------------------------------------------------------------

export const MIN_QUESTIONS_OF_TYPE_IN_LESSON = 2;

export function isFullTest(lesson: ReadingCandidate): boolean {
  return lesson.passages >= 3 && lesson.questions >= 36 && lesson.questions <= 42;
}

/** A visible lesson with at least two questions of the type; unattempted first, then the most of that type, then slug. */
export function pickReadingLesson(
  lessons: readonly ReadingCandidate[],
  type: string,
  excluded: ReadonlySet<string>,
  attempted: ReadonlySet<string>,
): ReadingCandidate | null {
  const matches = lessons.filter((lesson) => !excluded.has(lesson.slug) && (lesson.types[type] ?? 0) >= MIN_QUESTIONS_OF_TYPE_IN_LESSON);
  matches.sort((a, b) => Number(attempted.has(a.slug)) - Number(attempted.has(b.slug)) || (b.types[type] ?? 0) - (a.types[type] ?? 0) || a.slug.localeCompare(b.slug));
  return matches[0] ?? null;
}

/** A published section with a question of the type; unattempted first, then the most of that type, then slug and section. */
export function pickListeningSection(sections: readonly ListeningCandidate[], type: string, attempted: ReadonlySet<string>): ListeningCandidate | null {
  const isAttempted = (section: ListeningCandidate) => attempted.has(section.slug) || attempted.has(`${section.slug}:section-${section.sectionNumber}`);
  const matches = sections.filter((section) => (section.types[type] ?? 0) >= 1);
  matches.sort(
    (a, b) =>
      Number(isAttempted(a)) - Number(isAttempted(b)) || (b.types[type] ?? 0) - (a.types[type] ?? 0) || a.slug.localeCompare(b.slug) || a.sectionNumber - b.sectionNumber,
  );
  return matches[0] ?? null;
}

// --- the plan --------------------------------------------------------------------

export function buildStudyPlan(input: PlanInput): StudyPlanResource {
  const { goal, baseline, timeZone } = input;
  const today = dayKey(input.now, timeZone);
  const weekStart = weekStartOf(today);
  const weekEnd = shiftDay(weekStart, 6);

  if (!goal) {
    return { status: "NO_GOAL", timeZone, weekStart, weekEnd, goal: null, baseline: null, gapToGoal: null, pace: null, milestone: null, minutesPlanned: 0, items: [], completedItems: 0, totalItems: 0 };
  }

  const gap = baseline ? gapToTarget(goal.targetBand, baseline.overallBand) : null;
  const weeksLeft = weeksLeftUntilExam(goal.examDate, today);
  const phase = phaseOf(gap, weeksLeft);
  const suggested = gap !== null && gap > 0 && weeksLeft !== null ? suggestedWeeklyHours(gap, weeksLeft) : null;
  const pace = { phase, weeksLeft, suggestedWeeklyHours: suggested, enoughTime: suggested === null ? null : goal.weeklyHours >= suggested };

  // Rule 1: only this week's attempts count (the learner's own calendar day, not UTC).
  const attempts = input.attempts.filter((attempt) => dayKey(attempt.submittedAt, timeZone) >= weekStart);
  const doneInSkill = (skill: PlanSkill) => attempts.filter((attempt) => attempt.skill === skill).length;
  const doneOfType = (skill: PlanSkill, type: string) => attempts.filter((attempt) => attempt.skill === skill && attempt.types.includes(type)).length;

  // PLAN-04: this week's milestone band (rounded up to a half band) is the target of each Reading/Listening item;
  // without a milestone path it is the goal band.
  const milestone = milestoneForWeek(input.milestones ?? [], goal.targetBand, weekStart);
  const targetBand = ceilToHalfBand(milestone ? milestone.band : goal.targetBand);
  /**
   * Target accuracy and best result this week for a Reading/Listening item. The best result is the highest
   * score/maxScore among the given attempts. For a QUESTION_TYPE item that is the attempt's OVERALL accuracy, not
   * its accuracy on that type: per-type accuracy per attempt is not stored on the plan's attempt rows.
   */
  const targetFields = (skill: PlanSkill, counted: readonly WeekAttempt[]): Pick<PlanItemResource, "targetAccuracy" | "targetBand" | "bestAccuracy" | "metTarget"> => {
    if (skill !== "READING" && skill !== "LISTENING") return NO_TARGET;
    const targetAccuracy = requiredAccuracy(skill, targetBand);
    let best: number | null = null;
    for (const attempt of counted) {
      if (typeof attempt.score !== "number" || typeof attempt.maxScore !== "number" || attempt.maxScore <= 0) continue;
      const ratio = Math.min(1, Math.max(0, attempt.score / attempt.maxScore));
      if (best === null || ratio > best) best = ratio;
    }
    const bestAccuracy = best === null ? null : round3(best);
    return { targetAccuracy, targetBand, bestAccuracy, metTarget: best === null ? null : best >= targetAccuracy - MILESTONE_EPSILON };
  };

  const items: PlanItemResource[] = [];

  // Placement first when it is missing (or just taken this week: it is this week's first win).
  if (!baseline) {
    items.push({ key: "placement", kind: "PLACEMENT", skill: null, questionType: null, source: "PLACEMENT", evidence: null, target: 1, done: 0, completed: false, minutes: PLACEMENT_MINUTES, href: "/placement", lessonTitle: null, ...NO_TARGET });
  } else if (dayKey(baseline.takenAt, timeZone) >= weekStart) {
    items.push({ key: "placement", kind: "PLACEMENT", skill: null, questionType: null, source: "PLACEMENT", evidence: null, target: 1, done: 1, completed: true, minutes: PLACEMENT_MINUTES, href: "/placement", lessonTitle: null, ...NO_TARGET });
  }

  // Rule 5: a sprint with enough hours includes one full Reading test, if there is one to give.
  let budget = goal.weeklyHours * 60;
  const fullTestLessons = input.reading.filter(isFullTest);
  const fullTest =
    phase === "SPRINT" && goal.weeklyHours >= FULL_TEST_MIN_WEEKLY_HOURS
      ? [...fullTestLessons]
          .filter((lesson) => !input.excludedReading.has(lesson.slug))
          .sort((a, b) => Number(input.attemptedReading.has(a.slug)) - Number(input.attemptedReading.has(b.slug)) || a.slug.localeCompare(b.slug))[0] ?? null
      : null;
  if (fullTest) budget -= FULL_TEST_MINUTES;

  const counts = sessionCounts(budget, skillShares(phase, baseline));

  const typeItems: { accuracy: number; skill: PlanSkill; item: PlanItemResource }[] = [];
  const skillItems: PlanItemResource[] = [];

  for (const skill of SKILL_ORDER) {
    const sessions = counts[skill];
    if (sessions <= 0) continue;

    const weak = skill === "READING" || skill === "LISTENING" ? weakTypesFor(skill, skill === "READING" ? input.insights.reading : input.insights.listening, baseline) : [];
    if (weak.length > 0) {
      const targets = splitSessions(sessions, weak.length);
      weak.forEach((row, index) => {
        const target = targets[index];
        if (target <= 0) return;
        const done = doneOfType(skill, row.type);
        const link = typeLink(skill, row.type, input);
        typeItems.push({ accuracy: row.accuracy, skill, item: {
          key: `type:${skill}:${row.type}`,
          kind: "QUESTION_TYPE",
          skill,
          questionType: row.type,
          source: row.source,
          evidence: { correct: row.correct, answered: row.answered, accuracy: row.accuracy },
          target,
          done,
          completed: done >= target,
          minutes: target * SESSION_MINUTES[skill],
          href: link.href,
          lessonTitle: link.lessonTitle,
          ...targetFields(skill, attempts.filter((attempt) => attempt.skill === skill && attempt.types.includes(row.type))),
          ...(link.sectionNumber !== undefined ? { sectionNumber: link.sectionNumber } : {}),
        } });
      });
      continue;
    }

    const done = doneInSkill(skill);
    skillItems.push({
      key: `skill:${skill}`,
      kind: "SKILL",
      skill,
      questionType: null,
      source: "BALANCE",
      evidence: null,
      target: sessions,
      done,
      completed: done >= sessions,
      minutes: sessions * SESSION_MINUTES[skill],
      href: SKILL_HREF[skill],
      lessonTitle: null,
      ...targetFields(skill, attempts.filter((attempt) => attempt.skill === skill)),
    });
  }

  typeItems.sort((a, b) => a.accuracy - b.accuracy || SKILL_ORDER.indexOf(a.skill) - SKILL_ORDER.indexOf(b.skill));
  items.push(...typeItems.map((entry) => entry.item));

  if (fullTest) {
    const fullTestSlugs = new Set(fullTestLessons.map((lesson) => lesson.slug));
    const done = attempts.filter((attempt) => attempt.skill === "READING" && fullTestSlugs.has(attempt.lessonId)).length;
    items.push({
      key: "full-test",
      kind: "FULL_TEST",
      skill: "READING",
      questionType: null,
      source: "BALANCE",
      evidence: null,
      target: 1,
      done,
      completed: done >= 1,
      minutes: FULL_TEST_MINUTES,
      href: `/reading/${fullTest.slug}/start`,
      lessonTitle: fullTest.title,
      ...targetFields("READING", attempts.filter((attempt) => attempt.skill === "READING" && fullTestSlugs.has(attempt.lessonId))),
    });
  }
  items.push(...skillItems);

  return {
    status: "READY",
    timeZone,
    weekStart,
    weekEnd,
    goal: { targetBand: goal.targetBand, examDate: goal.examDate, weeklyHours: goal.weeklyHours },
    baseline: baseline
      ? { source: "PLACEMENT", overallBand: baseline.overallBand, readingBand: baseline.readingBand, listeningBand: baseline.listeningBand, takenAt: baseline.takenAt.toISOString() }
      : null,
    gapToGoal: gap,
    pace,
    milestone,
    minutesPlanned: items.filter((item) => item.kind !== "PLACEMENT").reduce((sum, item) => sum + item.minutes, 0),
    items,
    completedItems: items.filter((item) => item.completed).length,
    totalItems: items.length,
  };
}

/** Where "practise this type" goes: a real lesson when one has the type, the filtered list otherwise. */
function typeLink(skill: PlanSkill, type: string, input: PlanInput): { href: string; lessonTitle: string | null; sectionNumber?: number } {
  const query = encodeURIComponent(type);
  if (skill === "READING") {
    const lesson = pickReadingLesson(input.reading, type, input.excludedReading, input.attemptedReading);
    return lesson ? { href: `/reading/${lesson.slug}/start?scope=type:${query}`, lessonTitle: lesson.title } : { href: `/reading?type=${query}`, lessonTitle: null };
  }
  const section = pickListeningSection(input.listening, type, input.attemptedListening);
  return section
    ? { href: `/listening/${section.slug}/exam?section=${section.sectionNumber}`, lessonTitle: section.title, sectionNumber: section.sectionNumber }
    : { href: `/listening?type=${query}`, lessonTitle: null };
}
