import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { HttpExceptionFilter } from "../src/common/filters/http-exception.filter";
import { AUTHENTICATED_USER_PROVIDER, type AuthenticatedUser } from "../src/auth/current-user";
import { PrismaService } from "../src/prisma/prisma.service";
import { Prisma } from "../src/generated/prisma/client";
import { readingLessons, findReadingLesson } from "../src/reading/reading-content";
import { seedListeningTests } from "../src/listening/seed-data";
import { PLACEMENT_CONFIG } from "../src/placement/placement.config";
import {
  FULL_TEST_MINUTES,
  buildStudyPlan,
  daysBetween,
  isFullTest,
  phaseOf,
  pickListeningSection,
  pickReadingLesson,
  sessionCounts,
  skillShares,
  splitSessions,
  suggestedWeeklyHours,
  weakTypesFor,
  weekStartOf,
  weeksUntil,
  type InsightTypes,
  type ListeningCandidate,
  type PlanBaseline,
  type PlanInput,
  type ReadingCandidate,
} from "../src/study-plan/study-plan.rules";

// PLAN-02 — the weekly plan. The rules are pure, so they are pinned first, one
// by one; then the HTTP surface against an in-memory stand-in for the database.

const NOW = new Date("2026-12-11T10:00:00Z"); // a Friday; its week is 2026-12-07 .. 2026-12-13
const UTC = "UTC";

const type = (name: string, correct: number, answered: number, minAnswers = 5): InsightTypes => ({
  type: name,
  correct,
  answered,
  accuracy: Math.round((correct / answered) * 1000) / 1000,
  judged: answered >= minAnswers,
  weak: answered >= minAnswers && correct / answered < 0.6,
});

const baseline = (reading: number, listening: number, overall: number, byType: PlanBaseline["byType"] = [], takenAt = new Date("2026-11-01T00:00:00Z")): PlanBaseline => ({
  overallBand: overall,
  readingBand: reading,
  listeningBand: listening,
  takenAt,
  byType,
});

const lesson = (slug: string, types: Record<string, number>, extra: Partial<ReadingCandidate> = {}): ReadingCandidate => ({
  slug,
  title: slug.toUpperCase(),
  questions: Object.values(types).reduce((sum, count) => sum + count, 0),
  passages: 1,
  types,
  ...extra,
});

const fullTest = (slug: string): ReadingCandidate => lesson(slug, { TRUE_FALSE_NOT_GIVEN: 14, MULTIPLE_CHOICE: 26 }, { passages: 3 });

function input(overrides: Partial<PlanInput> = {}): PlanInput {
  return {
    goal: { targetBand: 6.5, examDate: null, weeklyHours: 6 },
    baseline: baseline(5.5, 6, 6),
    insights: { reading: [], listening: [] },
    attempts: [],
    now: NOW,
    timeZone: UTC,
    reading: [],
    excludedReading: new Set(),
    listening: [],
    attemptedReading: new Set(),
    attemptedListening: new Set(),
    ...overrides,
  };
}

describe("calendar", () => {
  it("starts the week on Monday and ends it on Sunday", () => {
    expect(weekStartOf("2026-12-07")).toBe("2026-12-07"); // Monday
    expect(weekStartOf("2026-12-11")).toBe("2026-12-07");
    expect(weekStartOf("2026-12-13")).toBe("2026-12-07"); // Sunday
    expect(weekStartOf("2026-12-14")).toBe("2026-12-14");
    expect(weekStartOf("2027-01-01")).toBe("2026-12-28"); // across the year
    const plan = buildStudyPlan(input());
    expect([plan.weekStart, plan.weekEnd]).toEqual(["2026-12-07", "2026-12-13"]);
  });

  it("counts whole weeks to the exam, at least one", () => {
    expect(daysBetween("2026-12-11", "2027-02-19")).toBe(70);
    expect(weeksUntil("2027-02-19", "2026-12-11")).toBe(10);
    expect(weeksUntil("2027-02-20", "2026-12-11")).toBe(11); // 71 days rounds up
    expect(weeksUntil("2026-12-11", "2026-12-11")).toBe(1);
    expect(weeksUntil("2026-12-01", "2026-12-11")).toBe(1); // already past
  });
});

describe("phase and pace", () => {
  it("picks the phase from the gap and the weeks left", () => {
    expect(phaseOf(null, 10)).toBe("NO_BASELINE");
    expect(phaseOf(0, 10)).toBe("MAINTAIN");
    expect(phaseOf(-1, 2)).toBe("MAINTAIN");
    expect(phaseOf(1, 4)).toBe("SPRINT");
    expect(phaseOf(1, 5)).toBe("BUILD");
    expect(phaseOf(1, null)).toBe("BUILD"); // no exam date: steady build
  });

  it("suggests hours from 100 per half band, clamped to 1..40", () => {
    expect(suggestedWeeklyHours(0.5, 10)).toBe(10);
    expect(suggestedWeeklyHours(1, 10)).toBe(20);
    expect(suggestedWeeklyHours(0.5, 300)).toBe(1);
    expect(suggestedWeeklyHours(3, 1)).toBe(40);
  });

  it("treats an exam date in the past as no exam date: no weeks left, never a SPRINT (PLAN-03)", () => {
    const past = buildStudyPlan(input({ goal: { targetBand: 6.5, examDate: "2026-12-01", weeklyHours: 6 } }));
    expect(past.pace).toEqual({ phase: "BUILD", weeksLeft: null, suggestedWeeklyHours: null, enoughTime: null });
    const today = buildStudyPlan(input({ goal: { targetBand: 6.5, examDate: "2026-12-11", weeklyHours: 6 } }));
    expect(today.pace).toMatchObject({ phase: "SPRINT", weeksLeft: 1 });
  });

  it("reports pace only when there is a gap and an exam date", () => {
    const withDate = buildStudyPlan(input({ goal: { targetBand: 6.5, examDate: "2027-02-19", weeklyHours: 6 } }));
    expect(withDate.pace).toEqual({ phase: "BUILD", weeksLeft: 10, suggestedWeeklyHours: 10, enoughTime: false });
    const enough = buildStudyPlan(input({ goal: { targetBand: 6.5, examDate: "2027-02-19", weeklyHours: 10 } }));
    expect(enough.pace?.enoughTime).toBe(true);
    const noDate = buildStudyPlan(input());
    expect(noDate.pace).toEqual({ phase: "BUILD", weeksLeft: null, suggestedWeeklyHours: null, enoughTime: null });
    const noBaseline = buildStudyPlan(input({ baseline: null, goal: { targetBand: 6.5, examDate: "2027-02-19", weeklyHours: 6 } }));
    expect(noBaseline.pace).toEqual({ phase: "NO_BASELINE", weeksLeft: 10, suggestedWeeklyHours: null, enoughTime: null });
  });
});

describe("split and sessions", () => {
  it("uses 30/30/20/20, 25 each to maintain, and moves points to the weaker tested skill", () => {
    expect(skillShares("BUILD", baseline(6, 6, 6))).toEqual({ READING: 30, LISTENING: 30, WRITING: 20, SPEAKING: 20 });
    expect(skillShares("BUILD", baseline(6, 6.5, 6))).toEqual({ READING: 40, LISTENING: 20, WRITING: 20, SPEAKING: 20 });
    expect(skillShares("BUILD", baseline(6.5, 6, 6.5))).toEqual({ READING: 20, LISTENING: 40, WRITING: 20, SPEAKING: 20 });
    expect(skillShares("BUILD", baseline(5, 6, 5.5))).toEqual({ READING: 45, LISTENING: 15, WRITING: 20, SPEAKING: 20 });
    expect(skillShares("BUILD", baseline(7, 6, 6.5))).toEqual({ READING: 15, LISTENING: 45, WRITING: 20, SPEAKING: 20 });
    expect(skillShares("BUILD", baseline(5.5, 5.5, 5.5))).toEqual({ READING: 30, LISTENING: 30, WRITING: 20, SPEAKING: 20 });
    expect(skillShares("BUILD", null)).toEqual({ READING: 30, LISTENING: 30, WRITING: 20, SPEAKING: 20 });
    expect(skillShares("MAINTAIN", baseline(5, 7, 6))).toEqual({ READING: 25, LISTENING: 25, WRITING: 25, SPEAKING: 25 });
  });

  it("turns minutes into sessions with caps, dropping zeros, and never an empty week", () => {
    expect(sessionCounts(60, { READING: 30, LISTENING: 30, WRITING: 20, SPEAKING: 20 })).toEqual({ READING: 1, LISTENING: 1, WRITING: 0, SPEAKING: 1 });
    expect(sessionCounts(2400, { READING: 30, LISTENING: 30, WRITING: 20, SPEAKING: 20 })).toEqual({ READING: 6, LISTENING: 6, WRITING: 3, SPEAKING: 5 });
    expect(sessionCounts(5, { READING: 30, LISTENING: 30, WRITING: 20, SPEAKING: 20 })).toEqual({ READING: 1, LISTENING: 0, WRITING: 0, SPEAKING: 0 });
  });

  it("splits sessions over one or two types", () => {
    expect(splitSessions(5, 1)).toEqual([5]);
    expect(splitSessions(5, 2)).toEqual([3, 2]);
    expect(splitSessions(6, 2)).toEqual([3, 3]);
  });
});

describe("weak question types", () => {
  const placement = baseline(6, 6, 6, [
    { skill: "READING", questionType: "TRUE_FALSE_NOT_GIVEN", correct: 1, total: 5 },
    { skill: "READING", questionType: "SHORT_ANSWER", correct: 1, total: 4 },
    { skill: "READING", questionType: "SENTENCE_COMPLETION", correct: 1, total: 2 }, // too few to say
    { skill: "LISTENING", questionType: "FORM_COMPLETION", correct: 5, total: 8 },
    { skill: "LISTENING", questionType: "MULTIPLE_CHOICE", correct: 1, total: 2 },
  ]);

  it("takes the weakest judged types from the learner's own answers: two for Reading, one for Listening", () => {
    const reading = [type("MATCHING_HEADINGS", 3, 10), type("TRUE_FALSE_NOT_GIVEN", 2, 10), type("SUMMARY_COMPLETION", 5, 10), type("SHORT_ANSWER", 9, 10), type("MULTIPLE_CHOICE", 1, 3)];
    expect(weakTypesFor("READING", reading, placement).map((row) => [row.type, row.source])).toEqual([
      ["TRUE_FALSE_NOT_GIVEN", "INSIGHTS"],
      ["MATCHING_HEADINGS", "INSIGHTS"],
    ]);
    const listening = [type("MAP_LABELLING", 1, 6), type("FORM_COMPLETION", 2, 6)];
    expect(weakTypesFor("LISTENING", listening, placement).map((row) => row.type)).toEqual(["MAP_LABELLING"]);
  });

  it("falls back to the entry test only when nothing is judged yet, and then to one type with enough answers", () => {
    expect(weakTypesFor("READING", [type("MATCHING_HEADINGS", 0, 4)], placement).map((row) => [row.type, row.source, row.answered])).toEqual([["TRUE_FALSE_NOT_GIVEN", "PLACEMENT", 5]]);
    expect(weakTypesFor("LISTENING", [], placement)).toEqual([]); // 5/8 is fine; 1/2 is too few answers
    expect(weakTypesFor("READING", [], null)).toEqual([]);
  });

  it("does not look at the entry test once the learner has judged types, even if none is weak", () => {
    expect(weakTypesFor("READING", [type("TRUE_FALSE_NOT_GIVEN", 9, 10)], placement)).toEqual([]);
  });
});

describe("pickers", () => {
  const lessons = [lesson("b-lesson", { SHORT_ANSWER: 4 }), lesson("a-lesson", { SHORT_ANSWER: 4 }), lesson("big", { SHORT_ANSWER: 6 }), lesson("one", { SHORT_ANSWER: 1 }), lesson("hidden", { SHORT_ANSWER: 9 })];

  it("Reading: never hidden or the entry-test lesson, at least two questions, unattempted first, then most of the type, then slug", () => {
    const excluded = new Set(["hidden"]);
    expect(pickReadingLesson(lessons, "SHORT_ANSWER", excluded, new Set())?.slug).toBe("big");
    expect(pickReadingLesson(lessons, "SHORT_ANSWER", excluded, new Set(["big"]))?.slug).toBe("a-lesson");
    expect(pickReadingLesson(lessons, "SHORT_ANSWER", excluded, new Set(["big", "a-lesson", "b-lesson"]))?.slug).toBe("big"); // all attempted: back to the most
    expect(pickReadingLesson(lessons, "MATCHING_HEADINGS", excluded, new Set())).toBeNull();
    expect(pickReadingLesson([lesson("one", { SHORT_ANSWER: 1 })], "SHORT_ANSWER", excluded, new Set())).toBeNull();
  });

  const sections: ListeningCandidate[] = [
    { slug: "t1", title: "T1", sectionNumber: 1, types: { FORM_COMPLETION: 8 } },
    { slug: "t1", title: "T1", sectionNumber: 2, types: { FORM_COMPLETION: 2, MULTIPLE_CHOICE: 8 } },
    { slug: "t2", title: "T2", sectionNumber: 1, types: { FORM_COMPLETION: 8 } },
  ];

  it("Listening: unattempted first, then most of the type, then slug and section", () => {
    expect(pickListeningSection(sections, "FORM_COMPLETION", new Set())).toMatchObject({ slug: "t1", sectionNumber: 1 });
    expect(pickListeningSection(sections, "FORM_COMPLETION", new Set(["t1:section-1"]))).toMatchObject({ slug: "t2", sectionNumber: 1 });
    expect(pickListeningSection(sections, "FORM_COMPLETION", new Set(["t1", "t2:section-1"]))).not.toBeNull(); // everything attempted: still offers one
    expect(pickListeningSection(sections, "MAP_LABELLING", new Set())).toBeNull();
  });
});

describe("the plan", () => {
  const exam10Weeks = "2027-02-19";

  it("worked example: T6.5, reading 5.5, listening 6.0, overall 6.0, 10 weeks, 6 hours a week", () => {
    const plan = buildStudyPlan(
      input({
        goal: { targetBand: 6.5, examDate: exam10Weeks, weeklyHours: 6 },
        insights: {
          reading: [type("TRUE_FALSE_NOT_GIVEN", 4, 10), type("SENTENCE_COMPLETION", 4, 8)],
          listening: [type("FORM_COMPLETION", 3, 10)],
        },
        reading: [lesson("tfng-lesson", { TRUE_FALSE_NOT_GIVEN: 5, SENTENCE_COMPLETION: 4 })],
        listening: [{ slug: "lt", title: "Listening test", sectionNumber: 2, types: { FORM_COMPLETION: 5 } }],
      }),
    );
    expect(plan.status).toBe("READY");
    expect(plan.gapToGoal).toBe(0.5);
    expect(plan.pace).toEqual({ phase: "BUILD", weeksLeft: 10, suggestedWeeklyHours: 10, enoughTime: false });
    expect(plan.items.map((item) => [item.key, item.target])).toEqual([
      ["type:LISTENING:FORM_COMPLETION", 5],
      ["type:READING:TRUE_FALSE_NOT_GIVEN", 3],
      ["type:READING:SENTENCE_COMPLETION", 3],
      ["skill:WRITING", 2],
      ["skill:SPEAKING", 5],
    ]);
    expect(plan.minutesPlanned).toBe(5 * 15 + 3 * 20 + 3 * 20 + 2 * 45 + 5 * 15);
    expect(plan.minutesPlanned).toBe(360);
    expect(plan.items[0]).toMatchObject({ href: "/listening/lt/exam?section=2", lessonTitle: "Listening test", sectionNumber: 2, source: "INSIGHTS", evidence: { correct: 3, answered: 10, accuracy: 0.3 } });
    expect(plan.items[1].href).toBe("/reading/tfng-lesson/start?scope=type:TRUE_FALSE_NOT_GIVEN");
    expect(plan.totalItems).toBe(5);
    expect(plan.completedItems).toBe(0);
  });

  it("links to the filtered list when no lesson has the type", () => {
    const plan = buildStudyPlan(input({ insights: { reading: [type("MATCHING_HEADINGS", 1, 8)], listening: [type("MAP_LABELLING", 1, 8)] } }));
    expect(plan.items.find((item) => item.questionType === "MATCHING_HEADINGS")).toMatchObject({ href: "/reading?type=MATCHING_HEADINGS", lessonTitle: null });
    expect(plan.items.find((item) => item.questionType === "MAP_LABELLING")).toMatchObject({ href: "/listening?type=MAP_LABELLING", lessonTitle: null });
  });

  it("SPRINT adds one full Reading test (hidden and attempted ones last) and takes its hour off the budget", () => {
    const goal = { targetBand: 7, examDate: "2027-01-01", weeklyHours: 6 };
    const reading = [fullTest("exam-a"), fullTest("exam-b"), lesson("short", { SHORT_ANSWER: 4 })];
    const plan = buildStudyPlan(input({ goal, baseline: baseline(6, 6, 6), reading, attemptedReading: new Set(["exam-a"]) }));
    expect(plan.pace).toEqual({ phase: "SPRINT", weeksLeft: 3, suggestedWeeklyHours: 40, enoughTime: false });
    expect(plan.items.map((item) => [item.key, item.target])).toEqual([
      ["full-test", 1],
      ["skill:READING", 5],
      ["skill:LISTENING", 6],
      ["skill:WRITING", 1],
      ["skill:SPEAKING", 4],
    ]);
    expect(plan.items[0]).toMatchObject({ kind: "FULL_TEST", minutes: FULL_TEST_MINUTES, href: "/reading/exam-b/start" });
    expect(isFullTest(fullTest("x"))).toBe(true);
    expect(isFullTest(lesson("short", { SHORT_ANSWER: 4 }))).toBe(false);

    const hidden = buildStudyPlan(input({ goal, baseline: baseline(6, 6, 6), reading, excludedReading: new Set(["exam-a", "exam-b"]) }));
    expect(hidden.items.some((item) => item.kind === "FULL_TEST")).toBe(false);
    const fewHours = buildStudyPlan(input({ goal: { ...goal, weeklyHours: 2 }, baseline: baseline(6, 6, 6), reading }));
    expect(fewHours.items.some((item) => item.kind === "FULL_TEST")).toBe(false);
  });

  it("MAINTAIN keeps all four skills level and gives no pace advice", () => {
    const plan = buildStudyPlan(input({ goal: { targetBand: 6, examDate: exam10Weeks, weeklyHours: 4 }, baseline: baseline(5.5, 6.5, 6.5) }));
    expect(plan.gapToGoal).toBe(-0.5);
    expect(plan.pace).toEqual({ phase: "MAINTAIN", weeksLeft: 10, suggestedWeeklyHours: null, enoughTime: null });
    expect(plan.items.map((item) => [item.key, item.target])).toEqual([
      ["skill:READING", 3],
      ["skill:LISTENING", 4],
      ["skill:WRITING", 1],
      ["skill:SPEAKING", 4],
    ]);
  });

  it("one hour a week still gives a small, honest plan; forty hours stays within the caps", () => {
    const one = buildStudyPlan(input({ goal: { targetBand: 6.5, examDate: null, weeklyHours: 1 } }));
    expect(one.items.map((item) => [item.key, item.target])).toEqual([
      ["skill:READING", 1],
      ["skill:LISTENING", 1],
      ["skill:SPEAKING", 1],
    ]);
    const forty = buildStudyPlan(input({ goal: { targetBand: 6.5, examDate: null, weeklyHours: 40 }, baseline: baseline(6, 6, 6) }));
    expect(forty.items.map((item) => item.target)).toEqual([6, 6, 3, 5]);
  });

  it("asks for the entry test first when there is none, and shows it done in the week it was taken", () => {
    const none = buildStudyPlan(input({ baseline: null }));
    expect(none.items[0]).toMatchObject({ kind: "PLACEMENT", href: "/placement", completed: false });
    expect(none.minutesPlanned).toBe(none.items.slice(1).reduce((sum, item) => sum + item.minutes, 0));
    expect(none.pace?.phase).toBe("NO_BASELINE");
    expect(none.gapToGoal).toBeNull();

    const thisWeek = buildStudyPlan(input({ baseline: baseline(5.5, 6, 6, [], new Date("2026-12-08T03:00:00Z")) }));
    expect(thisWeek.items[0]).toMatchObject({ kind: "PLACEMENT", completed: true });
    const lastWeek = buildStudyPlan(input());
    expect(lastWeek.items.some((item) => item.kind === "PLACEMENT")).toBe(false);
  });

  it("returns NO_GOAL without a goal", () => {
    const plan = buildStudyPlan(input({ goal: null }));
    expect(plan).toMatchObject({ status: "NO_GOAL", goal: null, baseline: null, pace: null, items: [], totalItems: 0 });
  });

  it("counts this week's attempts in the learner's own time zone", () => {
    // 2026-12-06T17:00Z is Monday 00:00 in Ho Chi Minh City but still Sunday in UTC.
    const attempt = { skill: "WRITING" as const, lessonId: "w", submittedAt: new Date("2026-12-06T17:00:00Z"), types: [] };
    const vietnam = buildStudyPlan(input({ now: new Date("2026-12-09T05:00:00Z"), timeZone: "Asia/Ho_Chi_Minh", attempts: [attempt] }));
    expect(vietnam.weekStart).toBe("2026-12-07");
    expect(vietnam.items.find((item) => item.key === "skill:WRITING")?.done).toBe(1);
    const utc = buildStudyPlan(input({ now: new Date("2026-12-09T05:00:00Z"), timeZone: UTC, attempts: [attempt] }));
    expect(utc.items.find((item) => item.key === "skill:WRITING")?.done).toBe(0);
  });

  it("counts a type as practised by distinct attempts with a graded answer of it, and marks completion", () => {
    const attempts = [1, 2, 3].map((index) => ({ skill: "READING" as const, lessonId: `l${index}`, submittedAt: new Date("2026-12-10T08:00:00Z"), types: index === 3 ? ["SHORT_ANSWER"] : ["TRUE_FALSE_NOT_GIVEN", "SHORT_ANSWER"] }));
    const plan = buildStudyPlan(input({ insights: { reading: [type("TRUE_FALSE_NOT_GIVEN", 2, 10)], listening: [] }, attempts }));
    const item = plan.items.find((candidate) => candidate.questionType === "TRUE_FALSE_NOT_GIVEN");
    expect(item).toMatchObject({ target: 6, done: 2, completed: false });
    const done = buildStudyPlan(input({ goal: { targetBand: 6.5, examDate: null, weeklyHours: 1 }, insights: { reading: [type("SHORT_ANSWER", 2, 10)], listening: [] }, attempts }));
    expect(done.items.find((candidate) => candidate.questionType === "SHORT_ANSWER")).toMatchObject({ target: 1, done: 3, completed: true });
    expect(done.completedItems).toBe(1);
  });
});

// --- HTTP -------------------------------------------------------------------------

const LEARNER: AuthenticatedUser = { id: "0192f3a4-0000-7000-8000-0000000000c1", role: "LEARNER" };
const OTHER: AuthenticatedUser = { id: "0192f3a4-0000-7000-8000-0000000000c2", role: "LEARNER" };
const FRESH: AuthenticatedUser = { id: "0192f3a4-0000-7000-8000-0000000000c3", role: "LEARNER" };

type Row = Record<string, unknown>;

const kakapo = findReadingLesson("kakapo-demo")!;
const kakapoTfng = kakapo.questions.filter((question) => question.questionType === "TRUE_FALSE_NOT_GIVEN");
const hiddenReading = new Set<string>();

function makeFakePrisma() {
  const goals: Row[] = [];
  const results: Row[] = [];
  const attempts: Row[] = [];
  const listeningQuestions = seedListeningTests.flatMap((test) =>
    test.sections.flatMap((section) => section.questions.map((question) => ({ questionNumber: question.questionNumber, questionType: question.questionType, section: { test: { slug: test.slug } } }))),
  );
  return {
    goals,
    results,
    attempts,
    learnerGoal: { findUnique: ({ where }: { where: { userId: string } }) => Promise.resolve(goals.find((goal) => goal.userId === where.userId) ?? null) },
    user: {
      findUnique: ({ where }: { where: { id: string } }) =>
        Promise.resolve({ id: where.id, email: "x@example.test", displayName: null, role: "LEARNER", emailVerified: true, createdAt: new Date(0), avatarKey: null }),
    },
    placementResult: {
      findMany: ({ where }: { where: { userId: string } }) => Promise.resolve(results.filter((row) => row.userId === where.userId)),
      findFirst: ({ where }: { where: { userId: string } }) =>
        Promise.resolve([...results].filter((row) => row.userId === where.userId).sort((a, b) => (b.takenAt as Date).getTime() - (a.takenAt as Date).getTime())[0] ?? null),
    },
    attempt: {
      findMany: ({ where }: { where: { userId: string; skill?: string | { in: string[] }; submittedAt?: { gte: Date } } }) => {
        if (where.skill === "SPEAKING") return Promise.resolve([]);
        let rows = attempts.filter((row) => row.userId === where.userId && row.status === "SUBMITTED");
        if (typeof where.skill === "object") rows = rows.filter((row) => where.skill && typeof where.skill === "object" && where.skill.in.includes(row.skill as string));
        if (where.submittedAt?.gte) rows = rows.filter((row) => (row.submittedAt as Date) >= where.submittedAt!.gte);
        return Promise.resolve(rows);
      },
    },
    listeningQuestion: { findMany: () => Promise.resolve(listeningQuestions) },
    listeningSection: {
      findMany: () =>
        Promise.resolve(
          seedListeningTests.flatMap((test) =>
            test.sections.map((section) => ({ sectionNumber: section.sectionNumber, test: { slug: test.slug, title: test.title }, questions: section.questions.map((question) => ({ questionType: question.questionType })) })),
          ),
        ),
    },
    writingAssessment: { findMany: () => Promise.resolve([]) },
    contentVisibility: { findMany: () => Promise.resolve([...hiddenReading].map((contentId) => ({ contentId }))) },
  };
}

function withInertDefaults<T extends object>(fake: T): T {
  const inert = new Proxy(() => undefined, { get: (_target, property) => (property === "then" ? undefined : () => Promise.resolve({ count: 0 })) });
  return new Proxy(fake, { get: (target, property, receiver) => (property in target ? Reflect.get(target, property, receiver) : property === "then" ? undefined : inert) });
}

describe("GET /learner/plan (e2e, in-memory database)", () => {
  let app: INestApplication;
  let fake: ReturnType<typeof makeFakePrisma>;
  let resolvedUser: AuthenticatedUser | null = LEARNER;
  const originalDatabaseUrl = process.env.DATABASE_URL;

  beforeAll(async () => {
    process.env.DATABASE_URL = "postgresql://ielts_water:ielts_water_dev@localhost:1/ielts_water";
    fake = makeFakePrisma();

    const goal = (userId: string) => ({ id: `g-${userId}`, userId, targetBand: new Prisma.Decimal(7), examDate: null, weeklyHours: 6, createdAt: new Date(), updatedAt: new Date() });
    fake.goals.push(goal(LEARNER.id), goal(OTHER.id));

    const placementRow = (userId: string, id: string) => ({
      id,
      userId,
      takenAt: new Date("2026-11-01T00:00:00Z"),
      readingLessonSlug: PLACEMENT_CONFIG.reading.lessonSlug,
      readingCorrect: 7,
      readingTotal: 13,
      readingBand: new Prisma.Decimal(5.5),
      listeningLessonSlug: PLACEMENT_CONFIG.listening.testSlug,
      listeningSectionNumber: 1,
      listeningCorrect: 6,
      listeningTotal: 10,
      listeningBand: new Prisma.Decimal(6),
      overallBand: new Prisma.Decimal(6),
      answers: { version: 1, reading: [], listening: [] },
      durationSeconds: null,
    });
    fake.results.push(placementRow(LEARNER.id, "placement-row-learner"), placementRow(OTHER.id, "placement-row-other"));

    // The learner got every True/False/Not Given of one Reading attempt wrong (six answers: enough to judge).
    fake.attempts.push({
      id: "attempt-row-learner",
      userId: LEARNER.id,
      skill: "READING",
      status: "SUBMITTED",
      lessonId: "kakapo-demo",
      submittedAt: new Date(),
      score: 0,
      maxScore: kakapoTfng.length,
      responses: kakapoTfng.map((question) => ({ questionId: question.id, questionNumber: question.questionNumber, userAnswer: "wrong", correctAnswerSnapshot: question.correctAnswer, isCorrect: false })),
    });

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(AUTHENTICATED_USER_PROVIDER)
      .useValue({ resolve: () => Promise.resolve(resolvedUser) })
      .overrideProvider(PrismaService)
      .useValue(withInertDefaults(fake))
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    app.setGlobalPrefix("/api/v1");
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    if (originalDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalDatabaseUrl;
  });

  const http = () => request(app.getHttpServer());

  it("requires sign-in", async () => {
    resolvedUser = null;
    expect((await http().get("/api/v1/learner/plan")).status).toBe(401);
    resolvedUser = LEARNER;
  });

  it("is NO_GOAL for a learner without a goal", async () => {
    resolvedUser = FRESH;
    const response = await http().get("/api/v1/learner/plan");
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: "NO_GOAL", goal: null, items: [], totalItems: 0 });
    resolvedUser = LEARNER;
  });

  it("builds a READY plan from the learner's own mistakes, linking to a real lesson", async () => {
    resolvedUser = LEARNER;
    const response = await http().get("/api/v1/learner/plan").query({ tz: "Asia/Ho_Chi_Minh" });
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      status: "READY",
      timeZone: "Asia/Ho_Chi_Minh",
      goal: { targetBand: 7, weeklyHours: 6 },
      baseline: { source: "PLACEMENT", overallBand: 6, readingBand: 5.5, listeningBand: 6 },
      gapToGoal: 1,
    });
    const tfng = response.body.items.find((item: { questionType: string }) => item.questionType === "TRUE_FALSE_NOT_GIVEN");
    expect(tfng).toMatchObject({ kind: "QUESTION_TYPE", skill: "READING", source: "INSIGHTS", evidence: { correct: 0, answered: kakapoTfng.length, accuracy: 0 }, done: 1 });
    // PLAN-04: target fields on a Reading item, the week's milestone on the plan.
    expect(tfng).toMatchObject({ targetAccuracy: expect.any(Number), targetBand: expect.any(Number), bestAccuracy: 0, metTarget: false });
    expect(response.body.milestone).toMatchObject({ weekIndex: expect.any(Number), totalWeeks: expect.any(Number), band: expect.any(Number) });
    expect(response.body.items.filter((item: { skill: string }) => item.skill === "WRITING").every((item: { targetAccuracy: null; metTarget: null }) => item.targetAccuracy === null && item.metTarget === null)).toBe(true);
    expect(tfng.href).toMatch(/^\/reading\/[a-z0-9-]+\/start\?scope=type:TRUE_FALSE_NOT_GIVEN$/);
    expect(tfng.href).not.toContain(PLACEMENT_CONFIG.reading.lessonSlug);
    expect(response.body.items.map((item: { href: string }) => item.href).every((href: string) => href.startsWith("/"))).toBe(true);
    expect(response.body.minutesPlanned).toBeGreaterThan(0);
  });

  it("never links the entry test's own Listening section as a next step", async () => {
    resolvedUser = LEARNER;
    const text = JSON.stringify((await http().get("/api/v1/learner/plan")).body);
    expect(text).not.toContain(`/listening/${PLACEMENT_CONFIG.listening.testSlug}/exam?section=${PLACEMENT_CONFIG.listening.sectionNumber}`);
  });

  it("never links a lesson an admin has hidden", async () => {
    resolvedUser = LEARNER;
    const first = await http().get("/api/v1/learner/plan");
    const slug = /^\/reading\/([a-z0-9-]+)\/start/.exec(first.body.items.find((item: { questionType: string }) => item.questionType === "TRUE_FALSE_NOT_GIVEN").href)![1];
    hiddenReading.add(slug);
    try {
      const second = await http().get("/api/v1/learner/plan");
      expect(JSON.stringify(second.body)).not.toContain(`/reading/${slug}/`);
      expect(second.body.items.find((item: { questionType: string }) => item.questionType === "TRUE_FALSE_NOT_GIVEN").href).toMatch(/^\/reading\/[a-z0-9-]+\/start\?scope=type:TRUE_FALSE_NOT_GIVEN$/);
    } finally {
      hiddenReading.delete(slug);
    }
    // Every lesson on offer must exist in the content.
    expect(readingLessons().some((candidate) => candidate.slug === slug)).toBe(true);
  });

  it("exposes no user or attempt id", async () => {
    resolvedUser = LEARNER;
    const text = JSON.stringify((await http().get("/api/v1/learner/plan")).body);
    for (const secret of [LEARNER.id, "attempt-row-learner", "placement-row-learner", `g-${LEARNER.id}`]) expect(text).not.toContain(secret);
  });

  it("keeps each learner's plan to their own work", async () => {
    resolvedUser = OTHER;
    const response = await http().get("/api/v1/learner/plan");
    expect(response.status).toBe(200);
    expect(response.body.items.some((item: { questionType: string | null }) => item.questionType === "TRUE_FALSE_NOT_GIVEN")).toBe(false);
    expect(response.body.items.every((item: { done: number }) => item.done === 0)).toBe(true);
    resolvedUser = LEARNER;
  });

  it("rejects an unknown time zone and any other query parameter", async () => {
    resolvedUser = LEARNER;
    expect((await http().get("/api/v1/learner/plan").query({ tz: "Mars/Olympus" })).status).toBe(400);
    expect((await http().get("/api/v1/learner/plan").query({ userId: OTHER.id })).status).toBe(400);
    expect((await http().get("/api/v1/learner/plan")).body.timeZone).toBe("UTC");
  });
});
