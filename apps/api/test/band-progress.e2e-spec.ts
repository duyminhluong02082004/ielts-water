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
import { PLACEMENT_CONFIG } from "../src/placement/placement.config";
import { readingLessons } from "../src/reading/reading-content";
import { seedListeningTests } from "../src/listening/seed-data";
import {
  ETA_MAX_WEEKS,
  MAX_POINTS,
  buildBandProgress,
  computeEta,
  computeTrend,
  fullListeningBand,
  fullReadingBand,
  type BandProgressInput,
  type PlacementRow,
  type ReadingLessonFacts,
} from "../src/study-plan/band-progress.rules";
import { weeksLeftUntilExam } from "../src/study-plan/study-plan.rules";

// PLAN-03 — band progress. The rules are pure, so they are pinned first; then the HTTP surface against an
// in-memory stand-in for the database.

const WEEK = 7 * 86_400_000;
const T0 = new Date("2026-09-01T00:00:00Z");
const at = (weeks: number) => new Date(T0.getTime() + weeks * WEEK);
const TODAY = "2026-12-11";

describe("weeks left until the exam", () => {
  it("is null without a date or once the exam has passed, at least one otherwise", () => {
    expect(weeksLeftUntilExam(null, TODAY)).toBeNull();
    expect(weeksLeftUntilExam("2026-12-10", TODAY)).toBeNull();
    expect(weeksLeftUntilExam("2026-12-11", TODAY)).toBe(1);
    expect(weeksLeftUntilExam("2027-02-19", TODAY)).toBe(10);
  });
});

describe("honest ETA", () => {
  const eta = (target: number, current: number, weeklyHours: number, examDate: string | null) => computeEta({ targetBand: target, currentBand: current, weeklyHours, examDate, today: TODAY });

  it("worked example: 6.0 to 7.0 at 6 h/week is 200 hours, 34 weeks; an exam in 16 weeks needs about 13 h/week", () => {
    const noExam = eta(7, 6, 6, null)!;
    expect(noExam).toMatchObject({ gap: 1, hoursNeeded: 200, weeksAtCurrentHours: 34, beyondHorizon: false, weeksLeft: null, onTrack: null, suggestedWeeklyHours: null, exceedsMaxHours: null, examPassed: false, maxWeeklyHours: 40 });
    expect(noExam.estimatedReachDate).toBe("2027-08-06"); // 34 weeks after 2026-12-11

    const behind = eta(7, 6, 6, "2027-04-02")!; // 16 weeks
    expect(behind).toMatchObject({ weeksLeft: 16, onTrack: false, suggestedWeeklyHours: 13, exceedsMaxHours: false });
  });

  it("is on track when the weeks at the current pace fit before the exam", () => {
    expect(eta(7, 6, 6, "2027-08-13")!).toMatchObject({ weeksLeft: 35, onTrack: true, suggestedWeeklyHours: null, exceedsMaxHours: null });
    expect(eta(7, 6, 6, "2027-08-06")!.onTrack).toBe(true); // exactly 34 weeks
    expect(eta(7, 6, 6, "2027-07-30")!.onTrack).toBe(false); // 33 weeks
  });

  it("says 'more than two years' past 104 weeks and flags a pace no week can hold", () => {
    const slow = eta(8, 6, 2, null)!; // 2.0 band, 400 h, 2 h/week = 200 weeks
    expect(slow).toMatchObject({ hoursNeeded: 400, weeksAtCurrentHours: 200, beyondHorizon: true, estimatedReachDate: null });
    expect(ETA_MAX_WEEKS).toBe(104);
    const tight = eta(8, 6, 2, "2027-02-05")!; // 8 weeks left
    expect(tight).toMatchObject({ weeksLeft: 8, onTrack: false, suggestedWeeklyHours: 40, exceedsMaxHours: true });
    expect(eta(8, 6, 20, null)!.beyondHorizon).toBe(false); // 20 weeks
    expect(eta(7, 6.5, 1, null)!).toMatchObject({ weeksAtCurrentHours: 100, beyondHorizon: false });
    expect(eta(7.5, 6.5, 1, null)!).toMatchObject({ weeksAtCurrentHours: 200, beyondHorizon: true });
  });

  it("treats a past exam date as no usable date", () => {
    expect(eta(7, 6, 6, "2026-12-01")!).toMatchObject({ examPassed: true, weeksLeft: null, onTrack: null, suggestedWeeklyHours: null, exceedsMaxHours: null });
  });

  it("has no ETA when the target is reached", () => {
    expect(eta(6.5, 6.5, 6, null)).toBeNull();
    expect(eta(6, 7, 6, null)).toBeNull();
  });
});

describe("trend from the entry-test sittings", () => {
  const sittings = (...pairs: [weeks: number, band: number][]) => pairs.map(([weeks, overallBand]) => ({ date: at(weeks), overallBand }));

  it("needs two sittings at least two weeks apart", () => {
    expect(computeTrend([], 7)).toBeNull();
    expect(computeTrend(sittings([0, 6]), 7)).toBeNull();
    expect(computeTrend(sittings([0, 6], [1.9, 6.5]), 7)).toBeNull();
    expect(computeTrend(sittings([0, 6], [2, 6.5]), 7)).not.toBeNull();
  });

  it("pins UP: 5.5, 6.0, 6.0 at weeks 0, 6, 12 is +0.5 fitted, 0.2 a month, 24 weeks to a gap of 1.0", () => {
    expect(computeTrend(sittings([0, 5.5], [6, 6], [12, 6]), 7)).toEqual({ sittings: 3, spanWeeks: 12, direction: "UP", bandsPerMonth: 0.2, weeksToTarget: 24 });
  });

  it("6.0 to 6.5 three weeks apart is UP and 6 weeks to a gap of 1.0", () => {
    expect(computeTrend(sittings([0, 6], [3, 6.5]), 7.5)).toMatchObject({ direction: "UP", weeksToTarget: 6, sittings: 2 });
  });

  it("is FLAT without a half-band fitted change, and gives no weeks to target", () => {
    expect(computeTrend(sittings([0, 6], [4, 6]), 7)).toMatchObject({ direction: "FLAT", bandsPerMonth: 0, weeksToTarget: null });
    expect(computeTrend(sittings([0, 6], [4, 6.5]), 7)).toMatchObject({ direction: "UP" }); // exactly +0.5 counts
    expect(computeTrend(sittings([0, 6], [8, 6.5]), 7)!.direction).toBe("UP");
  });

  it("is DOWN when the band falls by half a band or more, with no weeks to target", () => {
    expect(computeTrend(sittings([0, 6.5], [4, 6]), 7)).toMatchObject({ direction: "DOWN", weeksToTarget: null });
  });

  it("gives no weeks to target once the target is reached or when the trend is up but there is no goal", () => {
    expect(computeTrend(sittings([0, 6], [4, 7]), 7)).toMatchObject({ direction: "UP", weeksToTarget: null });
    expect(computeTrend(sittings([0, 6], [4, 7]), null)).toMatchObject({ direction: "UP", weeksToTarget: null });
  });

  it("caps weeks to target at 104", () => {
    expect(computeTrend(sittings([0, 6], [60, 6.5]), 9)).toMatchObject({ direction: "UP", weeksToTarget: 104 });
  });
});

// --- full-test eligibility ---------------------------------------------------------

const facts = (slug: string): ReadingLessonFacts => {
  const lesson = readingLessons().find((candidate) => candidate.slug === slug)!;
  const words = new Map<number, number>();
  for (const paragraph of lesson.paragraphs) words.set(paragraph.passageNumber, (words.get(paragraph.passageNumber) ?? 0) + paragraph.text.split(/\s+/).filter(Boolean).length);
  return { slug, title: lesson.title, questions: lesson.questions.length, passages: words.size, types: {}, minPassageWords: Math.min(...words.values()) };
};
const attempt = (lessonId: string, score: number | null, maxScore: number | null, submittedAt = at(1)) => ({ lessonId, score, maxScore, submittedAt });

describe("which attempts count as a band", () => {
  it("counts the complete Reading exam at full length, using the API table (not a stored band)", () => {
    expect(fullReadingBand(facts("complete-ielts-reading-exam"), attempt("complete-ielts-reading-exam", 40, 40))).toEqual({ band: 9, correct: 40, total: 40 });
    expect(fullReadingBand(facts("complete-ielts-reading-exam"), attempt("complete-ielts-reading-exam", 30, 40))?.band).toBe(7);
    expect(fullReadingBand(facts("complete-ielts-reading-exam"), attempt("complete-ielts-reading-exam", 20, 40))?.band).toBe(5.5);
  });

  it("does not count a scoped run, a single passage, a stub test, or an unscored attempt", () => {
    expect(fullReadingBand(facts("complete-ielts-reading-exam"), attempt("complete-ielts-reading-exam", 10, 13))).toBeNull(); // scoped to one passage
    expect(fullReadingBand(facts("kakapo-demo"), attempt("kakapo-demo", 39, 39))).toBeNull(); // 39 questions but one passage
    expect(fullReadingBand(facts("full-reading-test-demo"), attempt("full-reading-test-demo", 40, 40))).toBeNull(); // 24-word stub passages
    expect(fullReadingBand(facts("complete-ielts-reading-exam"), attempt("complete-ielts-reading-exam", null, 40))).toBeNull();
    expect(fullReadingBand(facts("complete-ielts-reading-exam"), attempt("complete-ielts-reading-exam", 41, 40))).toBeNull();
    expect(fullReadingBand(undefined, attempt("gone", 40, 40))).toBeNull();
  });

  it("counts a Listening test of 40 questions, not a single section", () => {
    const slugs = new Map([["community-centre-enrolment", "Community centre"]]);
    expect(fullListeningBand(slugs, attempt("community-centre-enrolment", 30, 40))).toEqual({ band: 7, correct: 30, total: 40 });
    expect(fullListeningBand(slugs, attempt("community-centre-enrolment:section-1", 9, 10))).toBeNull();
    expect(fullListeningBand(slugs, attempt("community-centre-enrolment", 9, 10))).toBeNull();
    expect(fullListeningBand(slugs, attempt("unpublished-test", 30, 40))).toBeNull();
  });
});

// --- the resource ------------------------------------------------------------------

const row = (weeks: number, overall: number, reading = overall, listening = overall): PlacementRow => ({ takenAt: at(weeks), overallBand: overall, readingBand: reading, listeningBand: listening });
const GOAL = { targetBand: 7, examDate: null, weeklyHours: 6 };

function input(overrides: Partial<BandProgressInput> = {}): BandProgressInput {
  return {
    goal: GOAL,
    results: [row(0, 6)],
    readingAttempts: [],
    listeningAttempts: [],
    readingLessons: [facts("complete-ielts-reading-exam"), facts("full-reading-test-demo"), facts("kakapo-demo")],
    listeningTests: new Map([["community-centre-enrolment", "Community centre"]]),
    timeZone: "UTC",
    today: TODAY,
    retake: { availableNow: true, nextAvailableAt: null },
    redoWindowHours: 24,
    cooldownDays: 14,
    ...overrides,
  };
}

describe("buildBandProgress", () => {
  it("is NO_GOAL without a goal, NO_BASELINE without an entry test, REACHED at the target", () => {
    expect(buildBandProgress(input({ goal: null })).status).toBe("NO_GOAL");
    const noBaseline = buildBandProgress(input({ results: [] }));
    expect(noBaseline).toMatchObject({ status: "NO_BASELINE", baseline: null, current: null, eta: null, trend: null, points: [] });
    const reached = buildBandProgress(input({ results: [row(0, 6), row(4, 7)] }));
    expect(reached).toMatchObject({ status: "REACHED", eta: null });
    expect(buildBandProgress(input({ goal: null, results: [row(0, 6)] })).baseline?.overallBand).toBe(6);
  });

  it("takes baseline from the first sitting and current from the last, one result per sitting (the last of it)", () => {
    const redo = { ...row(0, 5), takenAt: new Date(T0.getTime() + 3_600_000) };
    const result = buildBandProgress(input({ results: [row(0, 5.5), redo, row(6, 6, 6.5, 5.5)] }));
    expect(result.baseline).toMatchObject({ overallBand: 5, date: redo.takenAt.toISOString() });
    expect(result.current).toMatchObject({ overallBand: 6, readingBand: 6.5, listeningBand: 5.5 });
    expect(result.points.filter((point) => point.source === "PLACEMENT")).toHaveLength(2);
    expect(result.status).toBe("ESTIMATE");
    expect(result.eta?.gap).toBe(1);
  });

  it("keeps two sittings apart even when their rows share the same timestamp", () => {
    const sameInstant = { ...row(6, 6.5), takenAt: at(6) };
    const result = buildBandProgress(input({ results: [row(0, 5.5), row(6, 6), sameInstant] }));
    // The last row of the second sitting wins; the first sitting is not overwritten by it.
    expect(result.baseline).toMatchObject({ overallBand: 5.5 });
    expect(result.current).toMatchObject({ overallBand: 6.5 });
    expect(result.points.filter((point) => point.source === "PLACEMENT")).toHaveLength(2);
    // Two rows at one instant in a single sitting: still the later-listed one.
    const twins = buildBandProgress(input({ results: [{ ...row(0, 5), takenAt: at(0) }, { ...row(0, 5.5), takenAt: at(0) }] }));
    expect(twins.baseline).toMatchObject({ overallBand: 5.5 });
  });

  it("plots full tests ascending beside the sittings, but they never move the ETA or the trend", () => {
    const withTests = buildBandProgress(
      input({
        results: [row(0, 6), row(6, 6)],
        readingAttempts: [attempt("complete-ielts-reading-exam", 36, 40, at(3)), attempt("full-reading-test-demo", 40, 40, at(4)), attempt("kakapo-demo", 39, 39, at(4))],
        listeningAttempts: [attempt("community-centre-enrolment", 32, 40, at(2)), attempt("community-centre-enrolment:section-1", 10, 10, at(2))],
      }),
    );
    expect(withTests.points.map((point) => `${point.source}${"skill" in point ? `:${point.skill}:${point.band}` : ""}`)).toEqual(["PLACEMENT", "FULL_TEST:LISTENING:7.5", "FULL_TEST:READING:8", "PLACEMENT"]);
    expect(withTests.points.map((point) => point.date)).toEqual([...withTests.points.map((point) => point.date)].sort());
    const without = buildBandProgress(input({ results: [row(0, 6), row(6, 6)] }));
    expect(withTests.eta).toEqual(without.eta);
    expect(withTests.trend).toEqual(without.trend);
    expect(withTests.points.find((point) => point.source === "FULL_TEST" && point.skill === "LISTENING")).toMatchObject({ title: "Community centre", correct: 32, total: 40 });
  });

  it("keeps the MAX_POINTS most recent points", () => {
    const attempts = Array.from({ length: 40 }, (_, index) => attempt("complete-ielts-reading-exam", 30, 40, at(1 + index * 0.1)));
    const result = buildBandProgress(input({ readingAttempts: attempts }));
    expect(result.points).toHaveLength(MAX_POINTS);
    expect(result.points.at(-1)?.date).toBe(at(1 + 39 * 0.1).toISOString());
    // The baseline survives the trim even though 40 newer tests were taken.
    expect(result.points[0]).toMatchObject({ source: "PLACEMENT", date: at(0).toISOString() });
    expect(result.points.slice(1).every((point) => point.source === "FULL_TEST")).toBe(true);
  });

  it("does not turn a past exam date into 'one week left'", () => {
    const result = buildBandProgress(input({ goal: { ...GOAL, examDate: "2026-12-01" } }));
    expect(result.eta).toMatchObject({ examPassed: true, weeksLeft: null, onTrack: null });
  });
});

// --- HTTP --------------------------------------------------------------------------

const LEARNER: AuthenticatedUser = { id: "0192f3a4-0000-7000-8000-0000000000e1", role: "LEARNER" };
const OTHER: AuthenticatedUser = { id: "0192f3a4-0000-7000-8000-0000000000e2", role: "LEARNER" };
const NOGOAL: AuthenticatedUser = { id: "0192f3a4-0000-7000-8000-0000000000e3", role: "LEARNER" };
const STAFF: AuthenticatedUser = { id: "0192f3a4-0000-7000-8000-0000000000e4", role: "ADMIN" };
type Row = Record<string, unknown>;

function makeFakePrisma() {
  const goals: Row[] = [];
  const results: Row[] = [];
  const attempts: Row[] = [];
  return {
    goals,
    results,
    attempts,
    learnerGoal: { findUnique: ({ where }: { where: { userId: string } }) => Promise.resolve(goals.find((goal) => goal.userId === where.userId) ?? null) },
    user: { findUnique: ({ where }: { where: { id: string } }) => Promise.resolve({ id: where.id, email: "x@example.test", displayName: null, role: "LEARNER", emailVerified: true, createdAt: new Date(0), avatarKey: null }) },
    placementResult: {
      findMany: ({ where }: { where: { userId: string } }) =>
        Promise.resolve([...results].filter((item) => item.userId === where.userId).sort((a, b) => (a.takenAt as Date).getTime() - (b.takenAt as Date).getTime())),
      findFirst: ({ where }: { where: { userId: string } }) =>
        Promise.resolve([...results].filter((item) => item.userId === where.userId).sort((a, b) => (b.takenAt as Date).getTime() - (a.takenAt as Date).getTime())[0] ?? null),
    },
    attempt: {
      findMany: ({ where }: { where: { userId: string; skill: string | { in: string[] }; submittedAt?: { gte: Date } } }) =>
        Promise.resolve(
          attempts.filter(
            (item) =>
              item.userId === where.userId &&
              (typeof where.skill === "string" ? item.skill === where.skill : where.skill.in.includes(item.skill as string)) &&
              item.status === "SUBMITTED" &&
              item.score !== null &&
              item.maxScore !== null &&
              (!where.submittedAt || (item.submittedAt as Date) >= where.submittedAt.gte),
          ),
        ),
    },
    listeningTest: { findMany: () => Promise.resolve(seedListeningTests.map((test) => ({ slug: test.slug, title: test.title }))) },
  };
}

function withInertDefaults<T extends object>(fake: T): T {
  const inert = new Proxy(() => undefined, { get: (_target, property) => (property === "then" ? undefined : () => Promise.resolve({ count: 0 })) });
  return new Proxy(fake, { get: (target, property, receiver) => (property in target ? Reflect.get(target, property, receiver) : property === "then" ? undefined : inert) });
}

describe("GET /learner/band-progress (e2e, in-memory database)", () => {
  let app: INestApplication;
  let fake: ReturnType<typeof makeFakePrisma>;
  let resolvedUser: AuthenticatedUser | null = LEARNER;
  const originalDatabaseUrl = process.env.DATABASE_URL;
  const day = 86_400_000;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    process.env.DATABASE_URL = "postgresql://ielts_water:ielts_water_dev@localhost:1/ielts_water";
    fake = makeFakePrisma();

    const goal = (userId: string) => ({ id: `g-${userId}`, userId, targetBand: new Prisma.Decimal(7), examDate: null, weeklyHours: 6, createdAt: new Date(), updatedAt: new Date() });
    fake.goals.push(goal(LEARNER.id), goal(OTHER.id), goal(STAFF.id));
    const placement = (userId: string, id: string, daysAgo: number, overall: number) => ({
      id,
      userId,
      takenAt: new Date(Date.now() - daysAgo * day),
      readingLessonSlug: PLACEMENT_CONFIG.reading.lessonSlug,
      readingCorrect: 7,
      readingTotal: 13,
      readingBand: new Prisma.Decimal(overall),
      listeningLessonSlug: PLACEMENT_CONFIG.listening.testSlug,
      listeningSectionNumber: 1,
      listeningCorrect: 6,
      listeningTotal: 10,
      listeningBand: new Prisma.Decimal(overall),
      overallBand: new Prisma.Decimal(overall),
      answers: { version: 1, reading: [], listening: [] },
      durationSeconds: null,
    });
    fake.results.push(placement(LEARNER.id, "placement-first-secret", 60, 5.5), placement(LEARNER.id, "placement-second-secret", 20, 6), placement(OTHER.id, "placement-other-secret", 5, 4.5), placement(STAFF.id, "placement-staff", 2, 6));
    const submitted = (id: string, userId: string, skill: string, lessonId: string, score: number | null, maxScore: number | null, daysAgo: number, bandEstimate: number | null = null) => ({
      id, userId, skill, status: "SUBMITTED", lessonId, score, maxScore, bandEstimate, submittedAt: new Date(Date.now() - daysAgo * day),
    });
    fake.attempts.push(
      // bandEstimate 9 is bogus: the server must read 30/40 as band 7.
      submitted("attempt-full-secret", LEARNER.id, "READING", "complete-ielts-reading-exam", 30, 40, 10, 9),
      submitted("attempt-partial", LEARNER.id, "READING", "complete-ielts-reading-exam", 13, 13, 9, 9),
      submitted("attempt-stub", LEARNER.id, "READING", "full-reading-test-demo", 40, 40, 8, 9),
      submitted("attempt-listening-full", LEARNER.id, "LISTENING", "community-centre-enrolment", 28, 40, 15),
      submitted("attempt-listening-section", LEARNER.id, "LISTENING", "community-centre-enrolment:section-1", 10, 10, 14),
    );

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

  it("requires sign-in", async () => {
    resolvedUser = null;
    expect((await http().get("/api/v1/learner/band-progress")).status).toBe(401);
    resolvedUser = LEARNER;
  });

  it("is NO_GOAL for a learner without a goal", async () => {
    resolvedUser = NOGOAL;
    const response = await http().get("/api/v1/learner/band-progress");
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: "NO_GOAL", goal: null, eta: null, points: [], retake: { availableNow: true, nextAvailableAt: null, cooldownDays: 14 } });
    resolvedUser = LEARNER;
  });

  it("returns READY data: baseline and current, ascending points, full tests re-banded on the server, and an ETA", async () => {
    resolvedUser = LEARNER;
    const response = await http().get("/api/v1/learner/band-progress");
    expect(response.status).toBe(200);
    const body = response.body;
    expect(body).toMatchObject({ status: "ESTIMATE", timeZone: "UTC", goal: { targetBand: 7 }, baseline: { overallBand: 5.5 }, current: { overallBand: 6 } });
    expect(body.eta).toMatchObject({ gap: 1, hoursNeeded: 200, weeksAtCurrentHours: 34, beyondHorizon: false });
    expect(body.trend).toMatchObject({ sittings: 2, direction: "UP" }); // 5.5 to 6.0 over about six weeks
    // PLAN-04: the new fields exist. No exam date and 34 weeks at 6 h/week: a milestone path to the ETA date, no projection.
    expect(body.milestones.length).toBeGreaterThan(2);
    expect(body.milestones.at(-1)).toMatchObject({ band: 7, weekStart: body.eta.estimatedReachDate });
    expect(body.projection).toBeNull();
    expect(body.daily).toHaveLength(30);
    // Reading 30/40 (10 days ago), the 13/13 and stub 40/40 attempts, Listening 28/40 (15 days ago) and 10/10 (14 days ago): all count as accuracy.
    expect(body.daily.filter((entry: { readingAttempts: number }) => entry.readingAttempts > 0)).toHaveLength(3);
    expect(body.daily.filter((entry: { listeningAttempts: number }) => entry.listeningAttempts > 0)).toHaveLength(2);
    expect(body.dailyTarget).toEqual({ reading: expect.any(Number), listening: expect.any(Number) });
    // 2 sittings + the one full Reading test + the one full Listening test; partial, stub and section attempts are not bands.
    expect(body.points).toHaveLength(4);
    const dates: string[] = body.points.map((point: { date: string }) => point.date);
    expect(dates).toEqual([...dates].sort());
    expect(body.points.find((point: { skill?: string }) => point.skill === "READING")).toMatchObject({ band: 7, correct: 30, total: 40 });
    expect(body.points.find((point: { skill?: string }) => point.skill === "LISTENING")).toMatchObject({ band: 6.5, correct: 28, total: 40 });
    // The latest sitting is 20 days ago: the retake cooldown has passed.
    expect(body.retake).toEqual({ availableNow: true, nextAvailableAt: null, cooldownDays: 14 });
  });

  it("holds a learner to the cooldown, but not staff", async () => {
    resolvedUser = OTHER;
    const blocked = (await http().get("/api/v1/learner/band-progress")).body;
    expect(blocked.retake.availableNow).toBe(false);
    expect(new Date(blocked.retake.nextAvailableAt).getTime()).toBeCloseTo(Date.now() - 5 * day + 14 * day, -4);
    resolvedUser = STAFF;
    expect((await http().get("/api/v1/learner/band-progress")).body.retake).toEqual({ availableNow: true, nextAvailableAt: null, cooldownDays: 14 });
    resolvedUser = LEARNER;
  });

  it("keeps each learner's progress to their own work", async () => {
    resolvedUser = OTHER;
    const body = (await http().get("/api/v1/learner/band-progress")).body;
    expect(body.baseline.overallBand).toBe(4.5);
    expect(body.points).toHaveLength(1);
    resolvedUser = LEARNER;
  });

  it("exposes no user, attempt or result id and no lesson slug", async () => {
    resolvedUser = LEARNER;
    const text = JSON.stringify((await http().get("/api/v1/learner/band-progress")).body);
    for (const secret of [LEARNER.id, "attempt-full-secret", "placement-first-secret", "placement-second-secret", `g-${LEARNER.id}`, "complete-ielts-reading-exam", "community-centre-enrolment", PLACEMENT_CONFIG.reading.lessonSlug]) expect(text).not.toContain(secret);
    expect(readingLessons().length).toBeGreaterThan(0);
  });

  it("rejects an unknown time zone and any other query parameter", async () => {
    resolvedUser = LEARNER;
    expect((await http().get("/api/v1/learner/band-progress").query({ tz: "Mars/Olympus" })).status).toBe(400);
    expect((await http().get("/api/v1/learner/band-progress").query({ userId: OTHER.id })).status).toBe(400);
    expect((await http().get("/api/v1/learner/band-progress").query({ tz: "Asia/Ho_Chi_Minh" })).body.timeZone).toBe("Asia/Ho_Chi_Minh");
  });
});

