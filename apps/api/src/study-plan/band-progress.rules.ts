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

import { estimateListeningBand, estimateReadingBand, gapToTarget, groupSittings } from "../placement/placement.rules";
import { shiftDay } from "../progress/progress-rules";
import { HOURS_PER_HALF_BAND, MAX_SUGGESTED_WEEKLY_HOURS, isFullTest, suggestedWeeklyHours, weeksLeftUntilExam, type ReadingCandidate } from "./study-plan.rules";
import type { BandProgressEta, BandProgressPoint, BandProgressResource, BandProgressSnapshot, BandProgressTrend } from "./study-plan.schema";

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
};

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

// --- the resource ------------------------------------------------------------------

export function buildBandProgress(input: BandProgressInput): BandProgressResource {
  const { goal, timeZone } = input;
  const retake = { ...input.retake, cooldownDays: input.cooldownDays };

  // One representative result per sitting: the last one (a slip can be redone within the sitting window).
  // Mapped by position, not by timestamp: two rows saved at the same instant must not collapse into one.
  const ordered = [...input.results].sort((a, b) => a.takenAt.getTime() - b.takenAt.getTime());
  const sittings = groupSittings(ordered.map((row) => row.takenAt), input.redoWindowHours);
  let consumed = 0;
  const reps: PlacementRow[] = sittings.map((sitting) => {
    consumed += sitting.count;
    return ordered[consumed - 1];
  });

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

  return { status, timeZone, goal: goalResource, baseline, current, points, eta, trend, retake };
}
