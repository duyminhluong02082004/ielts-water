import { describe, expect, it } from "vitest";
import {
  buildDailySeries,
  milestonesFor,
  projectAtExam,
  type DailyAttempt,
} from "../src/study-plan/band-progress.rules";
import {
  MAX_MILESTONES,
  buildMilestones,
  buildStudyPlan,
  ceilToHalfBand,
  milestoneForWeek,
  requiredAccuracy,
  weekStartOf,
  type InsightTypes,
  type PlanInput,
  type WeekAttempt,
} from "../src/study-plan/study-plan.rules";

// PLAN-04 — target score per exercise, weekly milestones, daily accuracy and the "if I follow the plan"
// projection. All pure rules: no database.

describe("requiredAccuracy", () => {
  it("reads the minimum raw score of the table band at or above the wanted band, over 40", () => {
    expect(requiredAccuracy("READING", 6.5)).toBe(0.675); // 27/40
    expect(requiredAccuracy("LISTENING", 6.5)).toBe(0.65); // 26/40
    expect(requiredAccuracy("READING", 7)).toBe(0.75); // 30/40
    expect(requiredAccuracy("LISTENING", 6)).toBe(0.575); // 23/40
  });

  it("rounds the band up to a half band first", () => {
    expect(ceilToHalfBand(6.2)).toBe(6.5);
    expect(ceilToHalfBand(6.5)).toBe(6.5);
    expect(ceilToHalfBand(6.6)).toBe(7);
    expect(requiredAccuracy("READING", 6.2)).toBe(0.675);
    expect(requiredAccuracy("READING", 6.6)).toBe(0.75);
  });

  it("caps at the top row and floors at the lowest row", () => {
    expect(requiredAccuracy("READING", 9)).toBe(0.975); // 39/40
    expect(requiredAccuracy("LISTENING", 9.5)).toBe(0.975);
    expect(requiredAccuracy("READING", 2)).toBe(0.1); // lowest row: 4/40
    expect(requiredAccuracy("LISTENING", 1)).toBe(0.1);
  });
});

describe("buildMilestones", () => {
  const base = { baselineBand: 5, baselineDate: "2026-11-04", targetBand: 6.5, endDate: "2026-12-02" };

  it("is a straight path with one point per Monday and the target at the end date", () => {
    const points = buildMilestones(base);
    // Wed 2026-11-04 .. Wed 2026-12-02 is 28 days; Mondays 11-02, 11-09, 11-16, 11-23, 11-30.
    expect(points.map((point) => point.weekStart)).toEqual(["2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23", "2026-11-30", "2026-12-02"]);
    expect(points.map((point) => point.band)).toEqual([5, 5.3, 5.6, 6, 6.4, 6.5]);
    expect(points.every((point) => Math.round(point.band * 10) / 10 === point.band)).toBe(true);
  });

  it("starts at the baseline band even for a week that began before the baseline date", () => {
    expect(buildMilestones(base)[0]).toEqual({ weekStart: "2026-11-02", band: 5 });
  });

  it("an end date on a Monday is the last point and not a week of its own", () => {
    const points = buildMilestones({ ...base, endDate: "2026-11-30" });
    expect(points.at(-1)).toEqual({ weekStart: "2026-11-30", band: 6.5 });
    expect(points.filter((point) => point.weekStart === "2026-11-30")).toHaveLength(1);
  });

  it("is empty when the baseline already meets the target or the end is not after the baseline", () => {
    expect(buildMilestones({ ...base, baselineBand: 6.5 })).toEqual([]);
    expect(buildMilestones({ ...base, endDate: "2026-11-04" })).toEqual([]);
    expect(buildMilestones({ ...base, endDate: "2026-10-01" })).toEqual([]);
  });

  it("is capped at MAX_MILESTONES points", () => {
    const points = buildMilestones({ ...base, endDate: "2031-12-01" });
    expect(MAX_MILESTONES).toBe(104);
    expect(points).toHaveLength(104);
    expect(points[0].band).toBe(5);
    expect(points.at(-1)!.band).toBeLessThan(6.5);
  });
});

describe("milestoneForWeek", () => {
  const points = buildMilestones({ baselineBand: 5, baselineDate: "2026-11-04", targetBand: 6.5, endDate: "2026-12-02" });

  it("numbers the weeks of the path and gives this week's band", () => {
    expect(milestoneForWeek(points, 6.5, "2026-11-16")).toEqual({ weekIndex: 3, totalWeeks: 5, band: 5.6 });
    expect(milestoneForWeek(points, 6.5, "2026-11-02")).toMatchObject({ weekIndex: 1, totalWeeks: 5 });
  });

  it("is null for a week off the path or an empty path", () => {
    expect(milestoneForWeek(points, 6.5, "2026-12-07")).toBeNull();
    expect(milestoneForWeek(points, 6.5, "2026-10-26")).toBeNull();
    expect(milestoneForWeek([], 6.5, "2026-11-16")).toBeNull();
  });
});

describe("milestonesFor", () => {
  const goal = { targetBand: 6.5, examDate: null as string | null, weeklyHours: 10 };
  const baseline = { takenAt: new Date("2026-11-04T08:00:00Z"), overallBand: 5 };
  const run = (overrides: Partial<Parameters<typeof milestonesFor>[0]> = {}) =>
    milestonesFor({ goal, baseline, currentBand: 5.5, timeZone: "UTC", today: "2026-11-18", ...overrides });

  it("ends on the exam date when it is today or later", () => {
    expect(run({ goal: { ...goal, examDate: "2026-12-30" } }).at(-1)).toEqual({ weekStart: "2026-12-30", band: 6.5 });
  });

  it("otherwise ends on the ETA date from the weekly hours", () => {
    // 1.0 band to go from 5.5 is 200 hours; at 10 h/week that is 20 weeks.
    expect(run().at(-1)).toEqual({ weekStart: "2027-04-07", band: 6.5 });
    // A passed exam date falls back to the ETA too.
    expect(run({ goal: { ...goal, examDate: "2026-11-01" } }).at(-1)).toEqual({ weekStart: "2027-04-07", band: 6.5 });
  });

  it("is empty without a goal or baseline, when reached, or beyond the ETA horizon", () => {
    expect(run({ goal: null })).toEqual([]);
    expect(run({ baseline: null })).toEqual([]);
    expect(run({ currentBand: null })).toEqual([]);
    expect(run({ currentBand: 6.5 })).toEqual([]);
    expect(run({ goal: { ...goal, weeklyHours: 1 } })).toEqual([]); // 200 weeks
  });

  it("dates the baseline in the learner's zone", () => {
    const late = { takenAt: new Date("2026-11-01T18:00:00Z"), overallBand: 5 }; // already Monday 2 November in Vietnam
    const points = milestonesFor({ goal: { ...goal, examDate: "2026-12-30" }, baseline: late, currentBand: 5.5, timeZone: "Asia/Ho_Chi_Minh", today: "2026-11-18" });
    expect(points[0]).toEqual({ weekStart: "2026-11-02", band: 5 });
  });
});

describe("buildDailySeries", () => {
  const attempt = (skill: "READING" | "LISTENING", score: number | null, maxScore: number | null, at: string): DailyAttempt => ({ skill, score, maxScore, submittedAt: new Date(at) });

  it("has every one of the last 30 days, ending today, with nulls where nothing was done", () => {
    const series = buildDailySeries([], "2026-12-18", "UTC");
    expect(series).toHaveLength(30);
    expect(series[0].day).toBe("2026-11-19");
    expect(series[29].day).toBe("2026-12-18");
    expect(series.every((entry) => entry.reading === null && entry.listening === null && entry.readingAttempts === 0 && entry.listeningAttempts === 0)).toBe(true);
  });

  it("sums score and maxScore of a day's attempts per skill (weighted, not a mean of ratios)", () => {
    const series = buildDailySeries(
      [
        attempt("READING", 5, 10, "2026-12-17T08:00:00Z"),
        attempt("READING", 30, 30, "2026-12-17T20:00:00Z"),
        attempt("LISTENING", 6, 10, "2026-12-17T09:00:00Z"),
        attempt("READING", 8, 10, "2026-12-18T01:00:00Z"),
      ],
      "2026-12-18",
      "UTC",
    );
    expect(series.find((entry) => entry.day === "2026-12-17")).toMatchObject({ reading: 0.875, readingAttempts: 2, listening: 0.6, listeningAttempts: 1 });
    expect(series.find((entry) => entry.day === "2026-12-18")).toMatchObject({ reading: 0.8, listening: null });
  });

  it("groups by the learner's calendar day, ignores attempts out of range and without a usable score", () => {
    const attempts = [
      attempt("READING", 5, 10, "2026-12-17T20:00:00Z"), // 03:00 on the 18th in Vietnam
      attempt("READING", 5, 10, "2026-11-01T00:00:00Z"), // too old
      attempt("READING", null, 10, "2026-12-18T00:00:00Z"),
      attempt("READING", 5, null, "2026-12-18T00:00:00Z"),
      attempt("READING", 5, 0, "2026-12-18T00:00:00Z"),
    ];
    const vietnam = buildDailySeries(attempts, "2026-12-18", "Asia/Ho_Chi_Minh");
    expect(vietnam.at(-1)).toMatchObject({ day: "2026-12-18", reading: 0.5, readingAttempts: 1 });
    const utc = buildDailySeries(attempts, "2026-12-18", "UTC");
    expect(utc.at(-1)).toMatchObject({ reading: null, readingAttempts: 0 });
    expect(utc.find((entry) => entry.day === "2026-12-17")).toMatchObject({ reading: 0.5 });
    expect(utc.some((entry) => entry.day === "2026-11-01")).toBe(false);
  });
});

describe("projectAtExam", () => {
  const base = { currentBand: 5.5, targetBand: 6.5, examDate: "2027-03-20", weeklyHours: 6, weeksLeft: 14, suggestedWeeklyHours: 15, trend: null };

  it("falls short: floor of the half bands the hours buy, and the shortfall in weekly hours", () => {
    // 6 h x 14 weeks = 84 hours: no full half band yet.
    expect(projectAtExam(base)).toEqual({ atExamDate: "2027-03-20", byPlanBand: 5.5, reachesTarget: false, hoursShortfallPerWeek: 9, byTrendBand: null });
    // 10 h x 14 = 140 hours: one half band.
    expect(projectAtExam({ ...base, weeklyHours: 10 })).toMatchObject({ byPlanBand: 6, reachesTarget: false, hoursShortfallPerWeek: 5 });
  });

  it("reaches the target, never above it, with no shortfall", () => {
    const result = projectAtExam({ ...base, weeklyHours: 15, weeksLeft: 14 }); // 210 hours = two half bands
    expect(result).toMatchObject({ byPlanBand: 6.5, reachesTarget: true, hoursShortfallPerWeek: null });
    expect(projectAtExam({ ...base, weeklyHours: 40, weeksLeft: 52 })?.byPlanBand).toBe(6.5);
  });

  it("keeps a shortfall of zero at the weekly-hours cap", () => {
    expect(projectAtExam({ ...base, weeklyHours: 40, weeksLeft: 2, suggestedWeeklyHours: 40 })).toMatchObject({ reachesTarget: false, hoursShortfallPerWeek: 0 });
  });

  it("adds a trend projection rounded to a half band and clamped to 0..9", () => {
    expect(projectAtExam({ ...base, trend: { direction: "UP", bandsPerMonth: 0.2 } })?.byTrendBand).toBe(6); // 5.5 + 0.2/4.345 x 14 = 6.14
    expect(projectAtExam({ ...base, trend: { direction: "UP", bandsPerMonth: 0.5 } })?.byTrendBand).toBe(7); // 5.5 + 1.61 = 7.11
    expect(projectAtExam({ ...base, trend: { direction: "FLAT", bandsPerMonth: 0 } })?.byTrendBand).toBe(5.5);
    expect(projectAtExam({ ...base, trend: { direction: "DOWN", bandsPerMonth: -3 } })?.byTrendBand).toBe(0);
    expect(projectAtExam({ ...base, trend: { direction: "UP", bandsPerMonth: 5 } })?.byTrendBand).toBe(9);
  });

  it("is null without an upcoming exam date or when the target is reached", () => {
    expect(projectAtExam({ ...base, examDate: null })).toBeNull();
    expect(projectAtExam({ ...base, weeksLeft: null })).toBeNull();
    expect(projectAtExam({ ...base, currentBand: 6.5 })).toBeNull();
    expect(projectAtExam({ ...base, currentBand: 7 })).toBeNull();
  });
});

// --- plan item targets ---------------------------------------------------------------

const NOW = new Date("2026-12-11T10:00:00Z"); // Friday; week 2026-12-07 .. 2026-12-13
const type = (name: string, correct: number, answered: number): InsightTypes => ({ type: name, correct, answered, accuracy: Math.round((correct / answered) * 1000) / 1000, judged: true, weak: correct / answered < 0.6 });

function planInput(overrides: Partial<PlanInput> = {}): PlanInput {
  return {
    goal: { targetBand: 6.5, examDate: null, weeklyHours: 6 },
    baseline: { overallBand: 5.5, readingBand: 5.5, listeningBand: 6, takenAt: new Date("2026-11-01T00:00:00Z"), byType: [] },
    insights: { reading: [type("TRUE_FALSE_NOT_GIVEN", 2, 10)], listening: [] },
    attempts: [],
    now: NOW,
    timeZone: "UTC",
    reading: [],
    excludedReading: new Set(),
    listening: [],
    attemptedReading: new Set(),
    attemptedListening: new Set(),
    ...overrides,
  };
}

const weekAttempt = (over: Partial<WeekAttempt>): WeekAttempt => ({ skill: "READING", lessonId: "l", submittedAt: new Date("2026-12-09T08:00:00Z"), types: [], score: null, maxScore: null, ...over });

describe("plan item targets", () => {
  it("fills target fields on Reading/Listening items from the goal band when there is no milestone path", () => {
    const plan = buildStudyPlan(planInput());
    expect(plan.milestone).toBeNull();
    const reading = plan.items.find((item) => item.skill === "READING")!;
    expect(reading).toMatchObject({ targetBand: 6.5, targetAccuracy: 0.675, bestAccuracy: null, metTarget: null });
    const listening = plan.items.find((item) => item.skill === "LISTENING")!;
    expect(listening).toMatchObject({ targetBand: 6.5, targetAccuracy: 0.65, bestAccuracy: null, metTarget: null });
  });

  it("leaves Writing, Speaking and Placement items without target fields", () => {
    const plan = buildStudyPlan(planInput({ baseline: null }));
    const others = plan.items.filter((item) => item.skill === null || item.skill === "WRITING" || item.skill === "SPEAKING");
    expect(others.length).toBeGreaterThan(0);
    for (const item of others) expect(item).toMatchObject({ targetAccuracy: null, targetBand: null, bestAccuracy: null, metTarget: null });
    const full = buildStudyPlan(planInput());
    for (const item of full.items.filter((entry) => entry.skill === "WRITING" || entry.skill === "SPEAKING")) expect(item.targetAccuracy).toBeNull();
  });

  it("uses this week's milestone band (rounded up to a half band) and reports it on the plan", () => {
    const milestones = buildMilestones({ baselineBand: 5, baselineDate: "2026-11-04", targetBand: 6.5, endDate: "2027-01-06" });
    const plan = buildStudyPlan(planInput({ milestones }));
    expect(plan.milestone).not.toBeNull();
    expect(plan.milestone!.band).toBe(milestones.find((point) => point.weekStart === weekStartOf("2026-12-11"))!.band);
    const expectedBand = ceilToHalfBand(plan.milestone!.band);
    expect(expectedBand).toBeLessThan(6.5);
    const reading = plan.items.find((item) => item.skill === "READING")!;
    expect(reading.targetBand).toBe(expectedBand);
    expect(reading.targetAccuracy).toBe(requiredAccuracy("READING", expectedBand));
  });

  it("takes the best score of the attempts that count and compares it with the target", () => {
    const attempts = [
      weekAttempt({ lessonId: "a", types: ["TRUE_FALSE_NOT_GIVEN"], score: 5, maxScore: 10 }),
      weekAttempt({ lessonId: "b", types: ["TRUE_FALSE_NOT_GIVEN", "SHORT_ANSWER"], score: 8, maxScore: 10 }),
      weekAttempt({ lessonId: "c", types: ["SHORT_ANSWER"], score: 10, maxScore: 10 }), // another type: does not count
      weekAttempt({ lessonId: "d", types: ["TRUE_FALSE_NOT_GIVEN"], score: null, maxScore: null }), // no score
      weekAttempt({ lessonId: "e", types: ["TRUE_FALSE_NOT_GIVEN"], score: 3, maxScore: 0 }), // zero maximum
      weekAttempt({ lessonId: "old", types: ["TRUE_FALSE_NOT_GIVEN"], score: 10, maxScore: 10, submittedAt: new Date("2026-12-05T08:00:00Z") }), // last week
    ];
    const item = buildStudyPlan(planInput({ attempts })).items.find((entry) => entry.questionType === "TRUE_FALSE_NOT_GIVEN")!;
    expect(item).toMatchObject({ bestAccuracy: 0.8, targetAccuracy: 0.675, metTarget: true });

    const low = buildStudyPlan(planInput({ attempts: [weekAttempt({ types: ["TRUE_FALSE_NOT_GIVEN"], score: 5, maxScore: 10 })] })).items.find((entry) => entry.questionType === "TRUE_FALSE_NOT_GIVEN")!;
    expect(low).toMatchObject({ bestAccuracy: 0.5, metTarget: false });
  });

  it("counts a skill item from all of that skill's attempts", () => {
    const plan = buildStudyPlan(planInput({ insights: { reading: [], listening: [] }, attempts: [weekAttempt({ skill: "LISTENING", score: 27, maxScore: 40 }), weekAttempt({ skill: "READING", score: 10, maxScore: 40 })] }));
    expect(plan.items.find((item) => item.key === "skill:LISTENING")).toMatchObject({ bestAccuracy: 0.675, metTarget: true });
    expect(plan.items.find((item) => item.key === "skill:READING")).toMatchObject({ bestAccuracy: 0.25, metTarget: false });
  });
});
