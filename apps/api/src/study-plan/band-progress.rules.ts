/**
 * PLAN-03 — band progress against the entry-test baseline, as pure rules (no database, no Nest).
 *
 * Only two things are ever called a band here: the entry-test sittings (overall, Reading, Listening) and the
 * single-skill band of a full-length test, RE-COMPUTED on the server from the stored score with the tables in
 * placement.rules.ts. A stored attempt `bandEstimate` is a client-reported number and is never read. A partial
 * practice run is never turned into a band. The ETA and the trend use the entry-test sittings only: the full-test
 * points are drawn on the chart but do not move the estimate.
 *
 * Every figure is an estimate (100 hours per half band is a rule of thumb) and the web says "ước tính".
 */

import { estimateListeningBand, estimateReadingBand, gapToTarget, groupSittings, roundToHalfBand } from "../placement/placement.rules";
import { dayKey, shiftDay } from "../progress/progress-rules";
import {
  HOURS_PER_HALF_BAND,
  MAX_SUGGESTED_WEEKLY_HOURS,
  buildMilestones,
  ceilToHalfBand,
  isFullTest,
  milestoneForWeek,
  requiredAccuracy,
  suggestedWeeklyHours,
  weekStartOf,
  weeksLeftUntilExam,
  type ReadingCandidate,
} from "./study-plan.rules";
import type {
  BandProgressDaily,
  BandProgressEta,
  BandProgressPoint,
  BandProgressProjection,
  BandProgressResource,
  BandProgressSnapshot,
  BandProgressTrend,
  MilestonePoint,
} from "./study-plan.schema";

/** Beyond this the ETA is shown as "more than 2 years" instead of a date. */
export const ETA_MAX_WEEKS = 104;
export const MAX_POINTS = 30;
/** A Reading lesson only counts as a full paper when every passage is at least this long (drops the stub demo test). */
export const MIN_FULL_PASSAGE_WORDS = 300;
export const FULL_LISTENING_QUESTIONS = 40;
/** A trend needs two sittings at least this many days apart. */
export const TREND_MIN_SPAN_DAYS = 14;
/** The fitted change over the whole span must reach half a band to be called up or down. */
export const TREND_FLAT_BELOW = 0.5;
const WEEKS_PER_MONTH = 4.345;
const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;
/** Absorbs floating-point dust (1 / (1/24) is 24.000000000000004) before rounding up. */
const EPSILON = 1e-9;

const round1 = (value: number) => Math.round(value * 10) / 10;
const ceilSafe = (value: number) => Math.ceil(value - EPSILON);

// --- inputs ------------------------------------------------------------------------

export type PlacementRow = { takenAt: Date; overallBand: number; readingBand: number; listeningBand: number };

export type FullTestAttempt = { lessonId: string; score: number | null; maxScore: number | null; submittedAt: Date };

/** What eligibility needs to know about a Reading lesson: the plan's candidate plus how short its shortest passage is. */
export type ReadingLessonFacts = ReadingCandidate & { minPassageWords: number };

export type BandProgressInput = {
  goal: { targetBand: number; examDate: string | null; weeklyHours: number } | null;
  results: PlacementRow[];
  readingAttempts: FullTestAttempt[];
  listeningAttempts: FullTestAttempt[];
  readingLessons: ReadingLessonFacts[];
  /** Published Listening tests, slug to title; "slug:section-n" attempt ids are not in it, so a single section never counts. */
  listeningTests: ReadonlyMap<string, string>;
  timeZone: string;
  /** Today's calendar day in the learner's zone (YYYY-MM-DD). */
  today: string;
  retake: { availableNow: boolean; nextAvailableAt: string | null };
  redoWindowHours: number;
  cooldownDays: number;
  /** PLAN-04: submitted Reading/Listening attempts of the last 30 days or so; the rules pick the days they use. */
  dailyAttempts?: DailyAttempt[];
};

export type DailyAttempt = { skill: "READING" | "LISTENING"; score: number | null; maxScore: number | null; submittedAt: Date };

// --- full-test eligibility --------------------------------------------------------

/** A server-recomputed Reading band for a full-length paper, or null when the attempt is partial, scoped, or a stub. */
export function fullReadingBand(lesson: ReadingLessonFacts | undefined, attempt: FullTestAttempt): { band: number; correct: number; total: number } | null {
  if (!lesson || attempt.score === null || attempt.maxScore === null) return null;
  if (!isFullTest(lesson) || lesson.minPassageWords < MIN_FULL_PASSAGE_WORDS) return null;
  if (attempt.maxScore !== lesson.questions) return null;
  if (attempt.score < 0 || attempt.score > attempt.maxScore) return null;
  return { band: estimateReadingBand(attempt.score, attempt.maxScore), correct: attempt.score, total: attempt.maxScore };
}

/** A server-recomputed Listening band for a whole four-part test (40 questions), or null for a single section. */
export function fullListeningBand(listeningSlugs: ReadonlyMap<string, string>, attempt: FullTestAttempt): { band: number; correct: number; total: number } | null {
  if (attempt.score === null || attempt.maxScore === null) return null;
  if (!listeningSlugs.has(attempt.lessonId) || attempt.maxScore !== FULL_LISTENING_QUESTIONS) return null;
  if (attempt.score < 0 || attempt.score > attempt.maxScore) return null;
  return { band: estimateListeningBand(attempt.score, attempt.maxScore), correct: attempt.score, total: attempt.maxScore };
}

// --- ETA ---------------------------------------------------------------------------

export type EtaInput = { targetBand: number; currentBand: number; examDate: string | null; weeklyHours: number; today: string };

/** Null when the target is already reached. */
export function computeEta(input: EtaInput): BandProgressEta | null {
  const gap = gapToTarget(input.targetBand, input.currentBand);
  if (gap <= 0) return null;
  const hoursNeeded = (gap / 0.5) * HOURS_PER_HALF_BAND;
  const weeksAtCurrentHours = Math.ceil(hoursNeeded / input.weeklyHours);
  const beyondHorizon = weeksAtCurrentHours > ETA_MAX_WEEKS;
  const weeksLeft = weeksLeftUntilExam(input.examDate, input.today);
  const examPassed = input.examDate !== null && weeksLeft === null;
  const onTrack = weeksLeft === null ? null : weeksAtCurrentHours <= weeksLeft;
  const behind = weeksLeft !== null && onTrack === false;
  return {
    gap,
    hoursNeeded,
    weeksAtCurrentHours,
    beyondHorizon,
    estimatedReachDate: beyondHorizon ? null : shiftDay(input.today, 7 * weeksAtCurrentHours),
    weeksLeft,
    examPassed,
    onTrack,
    suggestedWeeklyHours: behind ? suggestedWeeklyHours(gap, weeksLeft) : null,
    exceedsMaxHours: behind ? hoursNeeded / weeksLeft > MAX_SUGGESTED_WEEKLY_HOURS : null,
    maxWeeklyHours: MAX_SUGGESTED_WEEKLY_HOURS,
  };
}

// --- trend -------------------------------------------------------------------------

/** Least-squares slope (bands per week) of the entry-test sittings over time; null without two sittings two weeks apart. */
export function computeTrend(sittings: readonly { date: Date; overallBand: number }[], targetBand: number | null): BandProgressTrend | null {
  if (sittings.length < 2) return null;
  const first = sittings[0].date.getTime();
  const spanMs = sittings[sittings.length - 1].date.getTime() - first;
  if (spanMs < TREND_MIN_SPAN_DAYS * DAY_MS) return null;
  const xs = sittings.map((sitting) => (sitting.date.getTime() - first) / WEEK_MS);
  const ys = sittings.map((sitting) => sitting.overallBand);
  const meanX = xs.reduce((a, b) => a + b, 0) / xs.length;
  const meanY = ys.reduce((a, b) => a + b, 0) / ys.length;
  const sxx = xs.reduce((sum, x) => sum + (x - meanX) ** 2, 0);
  const sxy = xs.reduce((sum, x, index) => sum + (x - meanX) * (ys[index] - meanY), 0);
  const slope = sxx === 0 ? 0 : sxy / sxx;
  const spanWeeks = spanMs / WEEK_MS;
  const fittedChange = Math.round(slope * spanWeeks * 1e6) / 1e6;
  const direction = Math.abs(fittedChange) < TREND_FLAT_BELOW - EPSILON ? "FLAT" : fittedChange > 0 ? "UP" : "DOWN";
  const gap = targetBand === null ? 0 : gapToTarget(targetBand, ys[ys.length - 1]);
  const weeksToTarget = direction === "UP" && gap > 0 ? Math.min(ETA_MAX_WEEKS, ceilSafe(gap / slope)) : null;
  return { sittings: sittings.length, spanWeeks: round1(spanWeeks), direction, bandsPerMonth: round1(slope * WEEKS_PER_MONTH), weeksToTarget };
}

// --- PLAN-04: milestones, daily accuracy, projection --------------------------------

export const DAILY_DAYS = 30;
const round3 = (value: number) => Math.round(value * 1000) / 1000;

/** One representative result per sitting: the last one (a slip can be redone within the sitting window). Mapped by position, not by timestamp. */
export function sittingRepresentatives(results: readonly PlacementRow[], redoWindowHours: number): PlacementRow[] {
  const ordered = [...results].sort((a, b) => a.takenAt.getTime() - b.takenAt.getTime());
  const sittings = groupSittings(ordered.map((row) => row.takenAt), redoWindowHours);
  let consumed = 0;
  return sittings.map((sitting) => {
    consumed += sitting.count;
    return ordered[consumed - 1];
  });
}

/**
 * The weekly band path from the first entry-test sitting to the goal band. It ends on the exam date when that is
 * today or later, otherwise on the ETA date from the weekly hours. Empty without a goal or baseline, when the goal is
 * reached, or when there is no end date (beyond the ETA horizon, exam date passed and no ETA date).
 */
export function milestonesFor(input: {
  goal: { targetBand: number; examDate: string | null; weeklyHours: number } | null;
  baseline: { takenAt: Date; overallBand: number } | null;
  currentBand: number | null;
  timeZone: string;
  today: string;
}): MilestonePoint[] {
  const { goal, baseline, currentBand, timeZone, today } = input;
  if (!goal || !baseline || currentBand === null || gapToTarget(goal.targetBand, currentBand) <= 0) return [];
  let endDate: string | null = null;
  if (weeksLeftUntilExam(goal.examDate, today) !== null) endDate = goal.examDate;
  else endDate = computeEta({ targetBand: goal.targetBand, currentBand, examDate: goal.examDate, weeklyHours: goal.weeklyHours, today })?.estimatedReachDate ?? null;
  if (!endDate) return [];
  return buildMilestones({ baselineBand: baseline.overallBand, baselineDate: dayKey(baseline.takenAt, timeZone), targetBand: goal.targetBand, endDate });
}

/** Per-day accuracy of the last DAILY_DAYS days ending today (learner's zone): sum(score) / sum(maxScore) of that day's attempts. Every day is present. */
export function buildDailySeries(attempts: readonly DailyAttempt[], today: string, timeZone: string): BandProgressDaily[] {
  const days = Array.from({ length: DAILY_DAYS }, (_, index) => shiftDay(today, index - (DAILY_DAYS - 1)));
  const sums = new Map<string, { score: number; max: number; count: number }>();
  for (const attempt of attempts) {
    if (attempt.score === null || attempt.maxScore === null || attempt.maxScore <= 0 || attempt.score < 0) continue;
    const key = `${dayKey(attempt.submittedAt, timeZone)}|${attempt.skill}`;
    const sum = sums.get(key) ?? { score: 0, max: 0, count: 0 };
    sum.score += Math.min(attempt.score, attempt.maxScore);
    sum.max += attempt.maxScore;
    sum.count += 1;
    sums.set(key, sum);
  }
  const accuracy = (day: string, skill: string) => {
    const sum = sums.get(`${day}|${skill}`);
    return sum ? round3(sum.score / sum.max) : null;
  };
  return days.map((day) => ({
    day,
    reading: accuracy(day, "READING"),
    listening: accuracy(day, "LISTENING"),
    readingAttempts: sums.get(`${day}|READING`)?.count ?? 0,
    listeningAttempts: sums.get(`${day}|LISTENING`)?.count ?? 0,
  }));
}

/**
 * "If I follow the plan": the band at the exam date. Null without an upcoming exam date or when the target is reached.
 *  - byPlanBand = min(target, current + floor(weeklyHours x weeksLeft / 100) x 0.5)  (100 hours per half band)
 *  - hoursShortfallPerWeek = suggestedWeeklyHours - weeklyHours (never below 0) when the plan falls short
 *  - byTrendBand = current + (bandsPerMonth / 4.345) x weeksLeft, clamped to 0..9, nearest half band
 */
export function projectAtExam(input: {
  currentBand: number;
  targetBand: number;
  examDate: string | null;
  weeklyHours: number;
  weeksLeft: number | null;
  suggestedWeeklyHours: number | null;
  trend: Pick<BandProgressTrend, "direction" | "bandsPerMonth"> | null;
}): BandProgressProjection | null {
  const { currentBand, targetBand, examDate, weeklyHours, weeksLeft, trend } = input;
  if (!examDate || weeksLeft === null || gapToTarget(targetBand, currentBand) <= 0) return null;
  const halfBandsEarned = Math.floor((weeklyHours * weeksLeft) / HOURS_PER_HALF_BAND + EPSILON);
  const byPlanBand = Math.min(targetBand, currentBand + halfBandsEarned * 0.5);
  const reachesTarget = byPlanBand >= targetBand;
  const hoursShortfallPerWeek = reachesTarget || input.suggestedWeeklyHours === null ? null : Math.max(0, input.suggestedWeeklyHours - weeklyHours);
  const byTrendBand = trend ? Math.min(9, Math.max(0, roundToHalfBand(currentBand + (trend.bandsPerMonth / WEEKS_PER_MONTH) * weeksLeft))) : null;
  return { atExamDate: examDate, byPlanBand, reachesTarget, hoursShortfallPerWeek, byTrendBand };
}

// --- the resource ------------------------------------------------------------------

export function buildBandProgress(input: BandProgressInput): BandProgressResource {
  const { goal, timeZone } = input;
  const retake = { ...input.retake, cooldownDays: input.cooldownDays };

  const reps = sittingRepresentatives(input.results, input.redoWindowHours);

  const snapshot = (row: PlacementRow): BandProgressSnapshot => ({ date: row.takenAt.toISOString(), overallBand: row.overallBand, readingBand: row.readingBand, listeningBand: row.listeningBand });
  const baseline = reps.length ? snapshot(reps[0]) : null;
  const current = reps.length ? snapshot(reps[reps.length - 1]) : null;

  const lessons = new Map(input.readingLessons.map((lesson) => [lesson.slug, lesson]));
  const fullTests: BandProgressPoint[] = [];
  for (const attempt of input.readingAttempts) {
    const result = fullReadingBand(lessons.get(attempt.lessonId), attempt);
    if (result) fullTests.push({ date: attempt.submittedAt.toISOString(), source: "FULL_TEST", skill: "READING", band: result.band, correct: result.correct, total: result.total, title: lessons.get(attempt.lessonId)!.title });
  }
  for (const attempt of input.listeningAttempts) {
    const result = fullListeningBand(input.listeningTests, attempt);
    if (result) fullTests.push({ date: attempt.submittedAt.toISOString(), source: "FULL_TEST", skill: "LISTENING", band: result.band, correct: result.correct, total: result.total, title: input.listeningTests.get(attempt.lessonId) ?? "Listening" });
  }
  const placementPoints: BandProgressPoint[] = reps.map((row) => ({ date: row.takenAt.toISOString(), source: "PLACEMENT", overallBand: row.overallBand, readingBand: row.readingBand, listeningBand: row.listeningBand }));
  // The most recent MAX_POINTS, but the baseline (first sitting) is always kept: it is what everything is measured from.
  const all = [...placementPoints, ...fullTests].sort((a, b) => a.date.localeCompare(b.date));
  const recent = all.slice(-MAX_POINTS);
  const first = placementPoints[0];
  const points = first && !recent.includes(first) ? [first, ...recent.slice(1)] : recent;

  const trend = computeTrend(reps.map((row) => ({ date: row.takenAt, overallBand: row.overallBand })), goal ? goal.targetBand : null);
  const goalResource = goal ? { targetBand: goal.targetBand, examDate: goal.examDate, weeklyHours: goal.weeklyHours } : null;

  let status: BandProgressResource["status"];
  let eta: BandProgressEta | null = null;
  if (!goal) status = "NO_GOAL";
  else if (!current) status = "NO_BASELINE";
  else if (gapToTarget(goal.targetBand, current.overallBand) <= 0) status = "REACHED";
  else {
    status = "ESTIMATE";
    eta = computeEta({ targetBand: goal.targetBand, currentBand: current.overallBand, examDate: goal.examDate, weeklyHours: goal.weeklyHours, today: input.today });
  }

  // PLAN-04
  const milestones = status === "ESTIMATE" ? milestonesFor({ goal, baseline: reps.length ? { takenAt: reps[0].takenAt, overallBand: reps[0].overallBand } : null, currentBand: current ? current.overallBand : null, timeZone, today: input.today }) : [];
  const weekBand = goal ? ceilToHalfBand(milestoneForWeek(milestones, goal.targetBand, weekStartOf(input.today))?.band ?? goal.targetBand) : null;
  const dailyTarget = { reading: weekBand === null ? null : requiredAccuracy("READING", weekBand), listening: weekBand === null ? null : requiredAccuracy("LISTENING", weekBand) };
  const daily = buildDailySeries(input.dailyAttempts ?? [], input.today, timeZone);
  const projection =
    status === "ESTIMATE" && goal && current && eta && eta.weeksLeft !== null
      ? projectAtExam({
          currentBand: current.overallBand,
          targetBand: goal.targetBand,
          examDate: goal.examDate,
          weeklyHours: goal.weeklyHours,
          weeksLeft: eta.weeksLeft,
          suggestedWeeklyHours: suggestedWeeklyHours(eta.gap, eta.weeksLeft),
          trend,
        })
      : null;

  return { status, timeZone, goal: goalResource, baseline, current, points, eta, trend, milestones, daily, dailyTarget, projection, retake };
}
