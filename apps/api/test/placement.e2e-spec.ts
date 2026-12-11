import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { HttpExceptionFilter } from "../src/common/filters/http-exception.filter";
import { AUTHENTICATED_USER_PROVIDER, type AuthenticatedUser } from "../src/auth/current-user";
import { PrismaService } from "../src/prisma/prisma.service";
import { Prisma } from "../src/generated/prisma/client";
import { findReadingLesson } from "../src/reading/reading-content";
import { seedListeningTests } from "../src/listening/seed-data";
import { PLACEMENT_CONFIG } from "../src/placement/placement.config";
import {
  ACADEMIC_READING_BAND_TABLE,
  LISTENING_BAND_TABLE,
  breakdownByType,
  estimateListeningBand,
  estimateReadingBand,
  gapToTarget,
  groupSittings,
  isAnswerCorrect,
  overallBand,
  retakeStatus,
  roundToHalfBand,
  scaleToForty,
  scoreAnswers,
} from "../src/placement/placement.rules";
import { isPlausibleExamDate } from "../src/placement/placement.schema";

// PLAN-01 — goal + entry test. Pure rules first, then the content self-check,
// then the HTTP surface against an in-memory stand-in for the database (CI has
// none; the real database path is exercised by hand against the test database).

describe("band estimate from a short sample", () => {
  it("scales the raw score to 40 questions", () => {
    expect(scaleToForty(13, 13)).toBe(40);
    expect(scaleToForty(0, 13)).toBe(0);
    expect(scaleToForty(5, 10)).toBe(20);
    expect(scaleToForty(7, 13)).toBe(22); // 21.5 rounds up
    expect(scaleToForty(3, 0)).toBe(0);
    expect(scaleToForty(99, 10)).toBe(40);
  });

  it("reads Academic Reading off its own table", () => {
    expect(estimateReadingBand(13, 13)).toBe(9);
    expect(estimateReadingBand(12, 13)).toBe(8.5); // 36.9 -> 37
    expect(estimateReadingBand(10, 13)).toBe(7); // 30.8 -> 31
    expect(estimateReadingBand(7, 13)).toBe(5.5); // 22
    expect(estimateReadingBand(4, 13)).toBe(4); // 12.3 -> 12
    expect(estimateReadingBand(0, 13)).toBe(2);
  });

  it("reads Listening off its own, different, table", () => {
    expect(estimateListeningBand(10, 10)).toBe(9);
    expect(estimateListeningBand(9, 10)).toBe(8); // 36
    expect(estimateListeningBand(8, 10)).toBe(7.5); // 32
    expect(estimateListeningBand(6, 10)).toBe(6); // 24
    expect(estimateListeningBand(3, 10)).toBe(4); // 12
    expect(estimateListeningBand(0, 10)).toBe(2);
    // The two tables differ (e.g. 32/40 is 7.5 for Listening but 7 for Reading).
    expect(estimateListeningBand(32, 40)).toBe(7.5);
    expect(estimateReadingBand(32, 40)).toBe(7);
    expect(ACADEMIC_READING_BAND_TABLE).not.toEqual(LISTENING_BAND_TABLE);
  });

  it("never lowers the band when more answers are right", () => {
    for (const estimate of [estimateReadingBand, estimateListeningBand]) {
      let previous = 0;
      for (let correct = 0; correct <= 13; correct++) {
        const band = estimate(correct, 13);
        expect(band).toBeGreaterThanOrEqual(previous);
        previous = band;
      }
    }
  });

  it("rounds the overall band to the nearest half, halves up", () => {
    expect(roundToHalfBand(6.25)).toBe(6.5);
    expect(roundToHalfBand(6.24)).toBe(6);
    expect(roundToHalfBand(6.75)).toBe(7);
    expect(overallBand(6, 6.5)).toBe(6.5);
    expect(overallBand(5.5, 6.5)).toBe(6);
    expect(overallBand(7, 8.5)).toBe(8);
    expect(overallBand(5, 5.5)).toBe(5.5);
  });

  it("reports the gap to the target in half bands", () => {
    expect(gapToTarget(7, 5.5)).toBe(1.5);
    expect(gapToTarget(6, 6)).toBe(0);
    expect(gapToTarget(6, 7)).toBe(-1);
  });
});

describe("scoring", () => {
  const keys = [
    { questionNumber: 1, questionType: "TRUE_FALSE_NOT_GIVEN", correctAnswer: "TRUE" },
    { questionNumber: 2, questionType: "TRUE_FALSE_NOT_GIVEN", correctAnswer: "NOT GIVEN" },
    { questionNumber: 3, questionType: "SHORT_ANSWER", correctAnswer: "healthier eating habits", acceptedAnswers: ["healthy eating habits"] },
  ];

  it("ignores case and spacing, accepts authored alternatives, and counts blanks as wrong", () => {
    const result = scoreAnswers(keys, { "1": "  true ", "2": "FALSE", "3": "Healthy   Eating habits" });
    expect(result.correct).toBe(2);
    expect(result.total).toBe(3);
    expect(result.questions.map((question) => question.correct)).toEqual([true, false, true]);
    expect(scoreAnswers(keys, {}).correct).toBe(0);
    expect(isAnswerCorrect("   ", "x")).toBe(false);
  });

  it("only scores questions that exist, so extra keys in the body change nothing", () => {
    expect(scoreAnswers(keys, { "1": "TRUE", "99": "anything" }).total).toBe(3);
  });

  it("breaks the result down by skill and question type", () => {
    const reading = scoreAnswers(keys, { "1": "TRUE", "2": "TRUE" }).questions;
    const listening = scoreAnswers([{ questionNumber: 1, questionType: "FORM_COMPLETION", correctAnswer: "6" }], { "1": "6" }).questions;
    expect(breakdownByType(reading, listening)).toEqual([
      { skill: "LISTENING", questionType: "FORM_COMPLETION", correct: 1, total: 1 },
      { skill: "READING", questionType: "SHORT_ANSWER", correct: 0, total: 1 },
      { skill: "READING", questionType: "TRUE_FALSE_NOT_GIVEN", correct: 1, total: 2 },
    ]);
  });
});

describe("exam date validation", () => {
  const now = new Date("2026-12-11T10:00:00Z");
  it("accepts today and the future, refuses the past, junk and the far future", () => {
    expect(isPlausibleExamDate("2026-12-11", now)).toBe(true);
    expect(isPlausibleExamDate("2027-03-01", now)).toBe(true);
    expect(isPlausibleExamDate("2026-12-10", now)).toBe(true); // a time zone ahead of UTC is still on this day
    expect(isPlausibleExamDate("2026-12-09", now)).toBe(false);
    expect(isPlausibleExamDate("2026-02-31", now)).toBe(false);
    expect(isPlausibleExamDate("tomorrow", now)).toBe(false);
    expect(isPlausibleExamDate("2040-01-01", now)).toBe(false);
  });
});

describe("placement content self-check", () => {
  const { reading, listening } = PLACEMENT_CONFIG;

  it("uses a complete Reading passage, not placeholder text", () => {
    const lesson = findReadingLesson(reading.lessonSlug);
    expect(lesson).not.toBeNull();
    const paragraphs = lesson!.paragraphs.filter((paragraph) => paragraph.passageNumber === reading.passageNumber);
    const words = paragraphs.map((paragraph) => paragraph.text).join(" ").split(/\s+/).length;
    expect(words).toBeGreaterThan(400);
    const questions = lesson!.questions.filter((question) => question.passageNumber === reading.passageNumber);
    expect(questions.length).toBeGreaterThanOrEqual(10);
    expect(new Set(questions.map((question) => question.questionNumber)).size).toBe(questions.length);
    for (const question of questions) {
      expect(question.correctAnswer.trim()).not.toBe("");
      // Only types the placement page can render: pick-one with options, or a typed answer.
      const typed = !question.options.length;
      if (typed) {
        const limit = reading.answerLimits[question.questionType];
        expect(limit, `${question.questionType} needs an answer limit in placement.config`).toBeDefined();
        expect(question.correctAnswer.trim().split(/\s+/).length).toBeLessThanOrEqual(limit.maxWords);
      } else {
        expect(question.options).toContain(question.correctAnswer);
      }
    }
  });

  it("uses a complete Listening section with a script and a key for every question", () => {
    const test = seedListeningTests.find((candidate) => candidate.slug === listening.testSlug);
    expect(test).toBeDefined();
    const section = test!.sections.find((candidate) => candidate.sectionNumber === listening.sectionNumber);
    expect(section).toBeDefined();
    expect(section!.questions.length).toBeGreaterThanOrEqual(8);
    expect(section!.script.length).toBeGreaterThan(5);
    for (const question of section!.questions) expect(question.correctAnswer.trim()).not.toBe("");
  });
});

// --- HTTP -------------------------------------------------------------------------

const LEARNER: AuthenticatedUser = { id: "0192f3a4-0000-7000-8000-000000000001", role: "LEARNER" };
const OTHER: AuthenticatedUser = { id: "0192f3a4-0000-7000-8000-000000000002", role: "LEARNER" };

const lesson = findReadingLesson(PLACEMENT_CONFIG.reading.lessonSlug)!;
const readingQuestions = lesson.questions.filter((question) => question.passageNumber === PLACEMENT_CONFIG.reading.passageNumber);
const seedTest = seedListeningTests.find((candidate) => candidate.slug === PLACEMENT_CONFIG.listening.testSlug)!;
const seedSection = seedTest.sections.find((candidate) => candidate.sectionNumber === PLACEMENT_CONFIG.listening.sectionNumber)!;

type GoalRow = { id: string; userId: string; targetBand: Prisma.Decimal; examDate: Date | null; weeklyHours: number; createdAt: Date; updatedAt: Date };
type ResultRow = Record<string, unknown> & { id: string; userId: string; takenAt: Date };

const roles = new Map<string, string>();

function makeFakePrisma() {
  const goals: GoalRow[] = [];
  const results: ResultRow[] = [];
  let counter = 0;
  return {
    goals,
    results,
    learnerGoal: {
      findUnique: ({ where }: { where: { userId: string } }) => Promise.resolve(goals.find((goal) => goal.userId === where.userId) ?? null),
      upsert: ({ where, create, update }: { where: { userId: string }; create: Partial<GoalRow>; update: Partial<GoalRow> }) => {
        const existing = goals.find((goal) => goal.userId === where.userId);
        if (existing) {
          Object.assign(existing, update, { updatedAt: new Date() });
          return Promise.resolve(existing);
        }
        const row = { id: `g${++counter}`, createdAt: new Date(), updatedAt: new Date(), ...create } as GoalRow;
        goals.push(row);
        return Promise.resolve(row);
      },
    },
    user: {
      findUnique: ({ where }: { where: { id: string } }) =>
        Promise.resolve({ id: where.id, email: "x@example.test", displayName: null, role: roles.get(where.id) ?? "LEARNER", emailVerified: true, createdAt: new Date(0), avatarKey: null }),
    },
    placementResult: {
      count: ({ where }: { where: { userId: string } }) => Promise.resolve(results.filter((row) => row.userId === where.userId).length),
      create: ({ data }: { data: Record<string, unknown> }) => {
        const row = { id: `r${++counter}`, takenAt: new Date(Date.now() + counter), ...data } as ResultRow;
        results.push(row);
        return Promise.resolve(row);
      },
      findFirst: ({ where }: { where: { userId: string } }) =>
        Promise.resolve([...results].filter((row) => row.userId === where.userId).sort((a, b) => b.takenAt.getTime() - a.takenAt.getTime())[0] ?? null),
      findMany: ({ where, take }: { where: { userId: string; takenAt?: { gte: Date } }; take?: number }) =>
        Promise.resolve(
          [...results]
            .filter((row) => row.userId === where.userId && (!where.takenAt || row.takenAt >= where.takenAt.gte))
            .sort((a, b) => b.takenAt.getTime() - a.takenAt.getTime())
            .slice(0, take),
        ),
    },
    listeningSection: {
      findFirst: () =>
        Promise.resolve({
          sectionNumber: seedSection.sectionNumber,
          title: seedSection.title ?? null,
          audioUrl: seedSection.audioUrl ?? null,
          script: seedSection.script,
          test: { title: seedTest.title },
          questions: seedSection.questions.map((question) => ({ ...question, acceptedAnswers: question.acceptedAnswers ?? [] })),
        }),
    },
  };
}

// Boot hooks elsewhere in the app (Arena, notifications...) touch other models; those get an inert stand-in.
function withInertDefaults<T extends object>(fake: T): T {
  const inert = new Proxy(() => undefined, {
    get: (_target, property) => (property === "then" ? undefined : () => Promise.resolve({ count: 0 })),
  });
  return new Proxy(fake, {
    get: (target, property, receiver) => (property in target ? Reflect.get(target, property, receiver) : property === "then" ? undefined : inert),
  });
}

describe("goal and placement endpoints (e2e, in-memory database)", () => {
  let app: INestApplication;
  let fake: ReturnType<typeof makeFakePrisma>;
  let resolvedUser: AuthenticatedUser | null = LEARNER;
  const originalDatabaseUrl = process.env.DATABASE_URL;

  beforeAll(async () => {
    process.env.DATABASE_URL = "postgresql://ielts_water:ielts_water_dev@localhost:1/ielts_water";
    fake = makeFakePrisma();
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

  // A role set by one test (the staff accounts) must not leak into the next one.
  beforeEach(() => {
    roles.clear();
  });

  afterAll(async () => {
    await app.close();
    if (originalDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalDatabaseUrl;
  });

  const http = () => request(app.getHttpServer());

  function allCorrect() {
    return {
      readingAnswers: Object.fromEntries(readingQuestions.map((question) => [String(question.questionNumber), question.correctAnswer])),
      listeningAnswers: Object.fromEntries(seedSection.questions.map((question) => [String(question.questionNumber), question.correctAnswer])),
    };
  }

  it("requires sign-in on every route", async () => {
    resolvedUser = null;
    for (const [method, path] of [["get", "/learner/goal"], ["put", "/learner/goal"], ["get", "/learner/summary"], ["get", "/placement/test"], ["post", "/placement/submit"], ["get", "/placement/results"]] as const) {
      const response = await http()[method](`/api/v1${path}`).send({});
      expect(response.status, `${method} ${path}`).toBe(401);
    }
    resolvedUser = LEARNER;
  });

  it("has no goal at first, then saves and overwrites one", async () => {
    resolvedUser = LEARNER;
    expect((await http().get("/api/v1/learner/goal")).body).toEqual({ goal: null });

    const saved = await http().put("/api/v1/learner/goal").send({ targetBand: 6.5, examDate: "2027-03-01", weeklyHours: 10 });
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({ targetBand: 6.5, examDate: "2027-03-01", weeklyHours: 10 });

    const changed = await http().put("/api/v1/learner/goal").send({ targetBand: 7, weeklyHours: 5 });
    expect(changed.body).toMatchObject({ targetBand: 7, examDate: null, weeklyHours: 5 });
    expect(fake.goals).toHaveLength(1);
    expect((await http().get("/api/v1/learner/goal")).body.goal).toMatchObject({ targetBand: 7 });
  });

  it("rejects goals outside the allowed bounds", async () => {
    const bad: unknown[] = [
      { targetBand: 3.5, weeklyHours: 5 },
      { targetBand: 9.5, weeklyHours: 5 },
      { targetBand: 6.3, weeklyHours: 5 },
      { targetBand: "7", weeklyHours: 5 },
      { targetBand: 7, weeklyHours: 0 },
      { targetBand: 7, weeklyHours: 41 },
      { targetBand: 7, weeklyHours: 2.5 },
      { targetBand: 7, weeklyHours: 5, examDate: "2020-01-01" },
      { targetBand: 7, weeklyHours: 5, examDate: "next spring" },
      { targetBand: 7, weeklyHours: 5, userId: OTHER.id },
      { weeklyHours: 5 },
    ];
    for (const body of bad) {
      const response = await http().put("/api/v1/learner/goal").send(body as object);
      expect(response.status, JSON.stringify(body)).toBe(400);
      expect(response.body.error.code).toBe("VALIDATION_FAILED");
    }
    expect((await http().put("/api/v1/learner/goal").send({ targetBand: 4, weeklyHours: 40 })).status).toBe(200);
    expect((await http().put("/api/v1/learner/goal").send({ targetBand: 9, weeklyHours: 1 })).status).toBe(200);
  });

  it("serves the test without any answer key", async () => {
    const response = await http().get("/api/v1/placement/test");
    expect(response.status).toBe(200);
    const body = response.body;
    expect(body.reading.questions).toHaveLength(readingQuestions.length);
    expect(body.listening.questions).toHaveLength(seedSection.questions.length);
    expect(body.reading.paragraphs.length).toBeGreaterThan(3);

    // No answer-bearing field anywhere in the payload.
    const json = JSON.stringify(body);
    for (const field of ["correctAnswer", "acceptedAnswers", "explanation", "explanationVi", "evidence", "keywords"]) {
      expect(json, field).not.toContain(`"${field}"`);
    }
    // And no answer text in the question objects (the listening script is the audio itself).
    for (const question of readingQuestions) {
      const served = body.reading.questions.find((candidate: { questionNumber: number }) => candidate.questionNumber === question.questionNumber);
      expect(Object.keys(served).sort()).toEqual(["answerHint", "instruction", "options", "questionNumber", "questionText", "questionType"]);
    }
    for (const question of body.listening.questions) {
      expect(Object.keys(question).sort()).toEqual(["kind", "options", "prompt", "questionNumber", "questionType"]);
    }
  });

  it("scores a perfect and a blank submission on the server", async () => {
    const perfect = await http().post("/api/v1/placement/submit").send({ ...allCorrect(), durationSeconds: 1500 });
    expect(perfect.status).toBe(201);
    expect(perfect.body).toMatchObject({
      durationSeconds: 1500,
      overallBand: 9,
      reading: { correct: readingQuestions.length, total: readingQuestions.length, band: 9 },
      listening: { correct: seedSection.questions.length, total: seedSection.questions.length, band: 9 },
    });
    expect(perfect.body.byType.length).toBeGreaterThan(3);

    const blank = await http().post("/api/v1/placement/submit").send({ readingAnswers: {}, listeningAnswers: {} });
    expect(blank.status).toBe(201);
    expect(blank.body).toMatchObject({ overallBand: 2, reading: { correct: 0 }, listening: { correct: 0 } });
  });

  it("never echoes the answer keys or the learner's typed text back", async () => {
    const wrong = await http().post("/api/v1/placement/submit").send({ readingAnswers: { "1": "FALSE", "6": "secretword" }, listeningAnswers: { "2": "secretword" } });
    expect(wrong.status).toBe(201);
    const json = JSON.stringify(wrong.body);
    expect(json).not.toContain("secretword");
    expect(json).not.toContain("correctAnswer");
    expect(wrong.body.reading.questions[0]).toEqual({ questionNumber: 1, questionType: "TRUE_FALSE_NOT_GIVEN", correct: false });
  });

  it("accepts the authored spelling variant 'meters' for question 6 (key: metres)", async () => {
    resolvedUser = { id: "0192f3a4-0000-7000-8000-0000000000d1", role: "LEARNER" }; // a fresh learner: the daily cap counts the others' rows
    const six = readingQuestions.find((question) => question.questionNumber === 6)!;
    expect(six.correctAnswer).toBe("metres");
    const submit = (answer: string) => http().post("/api/v1/placement/submit").send({ readingAnswers: { "6": answer }, listeningAnswers: {} });
    const flagFor = (body: { reading: { questions: { questionNumber: number; correct: boolean }[] } }) => body.reading.questions.find((question) => question.questionNumber === 6)?.correct;
    expect(flagFor((await submit("Meters")).body)).toBe(true);
    expect(flagFor((await submit("metres")).body)).toBe(true);
    expect(flagFor((await submit("meter")).body)).toBe(false);
    resolvedUser = LEARNER;
  });

  it("validates the submission body", async () => {
    for (const body of [
      {},
      { readingAnswers: {} },
      { readingAnswers: { abc: "x" }, listeningAnswers: {} },
      { readingAnswers: { "1": 5 }, listeningAnswers: {} },
      { readingAnswers: { "1": "x".repeat(201) }, listeningAnswers: {} },
      { readingAnswers: {}, listeningAnswers: {}, durationSeconds: -1 },
      { readingAnswers: {}, listeningAnswers: {}, userId: OTHER.id },
    ]) {
      expect((await http().post("/api/v1/placement/submit").send(body)).status, JSON.stringify(body)).toBe(400);
    }
  });

  it("lists only the caller's results, newest first, and summarises goal plus gap", async () => {
    const mine = await http().get("/api/v1/placement/results").query({ limit: 2 });
    expect(mine.status).toBe(200);
    expect(mine.body.items).toHaveLength(2);
    expect(new Date(mine.body.items[0].takenAt).getTime()).toBeGreaterThan(new Date(mine.body.items[1].takenAt).getTime());

    resolvedUser = OTHER;
    expect((await http().get("/api/v1/placement/results")).body.items).toEqual([]);
    const emptySummary = await http().get("/api/v1/learner/summary");
    expect(emptySummary.body).toEqual({ goal: null, latestPlacement: null, gapToGoal: null, placementRequired: true, placementRetake: { availableNow: true, nextAvailableAt: null, cooldownDays: 14 } });

    resolvedUser = LEARNER;
    const summary = await http().get("/api/v1/learner/summary");
    expect(summary.body.goal).toMatchObject({ targetBand: 9 });
    expect(summary.body.latestPlacement.id).toBe(mine.body.items[0].id);
    expect(summary.body.gapToGoal).toBe(9 - summary.body.latestPlacement.overallBand);
  });

  it("requires the entry test only from learners without a result (PLAN-01b)", async () => {
    const fresh: AuthenticatedUser = { id: "0192f3a4-0000-7000-8000-0000000000a1", role: "LEARNER" };
    resolvedUser = fresh;
    expect((await http().get("/api/v1/learner/summary")).body.placementRequired).toBe(true);
    expect((await http().get("/api/v1/auth/me")).body.placementRequired).toBe(true);

    expect((await http().post("/api/v1/placement/submit").send({ readingAnswers: {}, listeningAnswers: {} })).status).toBe(201);
    expect((await http().get("/api/v1/learner/summary")).body.placementRequired).toBe(false);
    expect((await http().get("/api/v1/auth/me")).body.placementRequired).toBe(false);

    for (const [index, role] of (["ADMIN", "TEACHER", "MODERATOR"] as const).entries()) {
      const staff: AuthenticatedUser = { id: `0192f3a4-0000-7000-8000-0000000000b${index}`, role };
      roles.set(staff.id, role);
      resolvedUser = staff;
      expect((await http().get("/api/v1/learner/summary")).body.placementRequired, role).toBe(false);
      const me = await http().get("/api/v1/auth/me");
      expect(me.body.role).toBe(role);
      expect(me.body.placementRequired, role).toBe(false);
    }
    resolvedUser = LEARNER;
  });

  it("caps how many results one learner can store per day", async () => {
    resolvedUser = { id: "0192f3a4-0000-7000-8000-000000000003", role: "LEARNER" };
    const submit = () => http().post("/api/v1/placement/submit").send({ readingAnswers: {}, listeningAnswers: {} });
    for (let index = 0; index < PLACEMENT_CONFIG.maxSubmissionsPerDay; index++) expect((await submit()).status).toBe(201);
    const refused = await submit();
    expect(refused.status).toBe(429);
    expect(refused.body.error.code).toBe("PLACEMENT_LIMIT_REACHED");
    resolvedUser = LEARNER;
  });

  it("refuses a retake inside the 14-day cooldown with the date it opens, but allows a redo and staff (PLAN-03)", async () => {
    const day = 24 * 60 * 60 * 1000;
    const seed = (userId: string, ageMs: number) => fake.results.push({ id: `seed-${userId}-${ageMs}`, userId, takenAt: new Date(Date.now() - ageMs), readingLessonSlug: "x", readingCorrect: 0, readingTotal: 13, readingBand: new Prisma.Decimal(4), listeningLessonSlug: "y", listeningSectionNumber: 1, listeningCorrect: 0, listeningTotal: 10, listeningBand: new Prisma.Decimal(4), overallBand: new Prisma.Decimal(4), answers: {}, durationSeconds: null });
    const submit = () => http().post("/api/v1/placement/submit").send({ readingAnswers: {}, listeningAnswers: {} });

    // A learner who sat the test two days ago: too soon, and the body says when.
    const sat: AuthenticatedUser = { id: "0192f3a4-0000-7000-8000-0000000000f1", role: "LEARNER" };
    seed(sat.id, 2 * day);
    resolvedUser = sat;
    const summary = await http().get("/api/v1/learner/summary");
    expect(summary.body.placementRetake).toMatchObject({ availableNow: false, cooldownDays: 14 });
    const refused = await submit();
    expect(refused.status).toBe(429);
    expect(refused.body.error.code).toBe("PLACEMENT_RETAKE_TOO_SOON");
    expect(new Date(refused.body.error.details.nextAvailableAt).getTime()).toBeCloseTo(Date.now() - 2 * day + 14 * day, -4);
    expect(refused.body.error.details.cooldownDays).toBe(14);
    expect(refused.body.error.details.nextAvailableAt).toBe(summary.body.placementRetake.nextAvailableAt);
    expect(fake.results.filter((row) => row.userId === sat.id)).toHaveLength(1);

    // 15 days after: allowed, and it is a new row; the gate stays off (a retake only adds a row).
    const later: AuthenticatedUser = { id: "0192f3a4-0000-7000-8000-0000000000f2", role: "LEARNER" };
    seed(later.id, 15 * day);
    resolvedUser = later;
    expect((await submit()).status).toBe(201);
    expect((await http().get("/api/v1/learner/summary")).body.placementRequired).toBe(false);
    expect((await http().get("/api/v1/auth/me")).body.placementRequired).toBe(false);
    // ...and right after, a redo inside the same sitting is still fine.
    expect((await submit()).status).toBe(201);
    expect((await http().get("/api/v1/learner/summary")).body.placementRetake).toEqual({ availableNow: true, nextAvailableAt: null, cooldownDays: 14 });

    // A first-timer is always allowed; staff are exempt from the cooldown but not from the daily cap.
    resolvedUser = { id: "0192f3a4-0000-7000-8000-0000000000f3", role: "LEARNER" };
    expect((await submit()).status).toBe(201);
    const admin: AuthenticatedUser = { id: "0192f3a4-0000-7000-8000-0000000000f4", role: "ADMIN" };
    roles.set(admin.id, "ADMIN");
    seed(admin.id, 2 * day);
    resolvedUser = admin;
    expect((await http().get("/api/v1/learner/summary")).body.placementRetake).toEqual({ availableNow: true, nextAvailableAt: null, cooldownDays: 14 });
    expect((await submit()).status).toBe(201);
    for (let index = 0; index < PLACEMENT_CONFIG.maxSubmissionsPerDay; index++) await submit();
    expect((await submit()).body.error.code).toBe("PLACEMENT_LIMIT_REACHED");
    resolvedUser = LEARNER;
  });
});

describe("retake sittings (PLAN-03)", () => {
  const t0 = new Date("2026-12-01T08:00:00Z");
  const at = (hours: number) => new Date(t0.getTime() + hours * 3_600_000);
  const status = (takenAts: Date[], now: Date) => retakeStatus(takenAts, now, 14, 24);

  it("groups results into sittings by the first result's 24-hour window, the last one representing it", () => {
    expect(groupSittings([], 24)).toEqual([]);
    expect(groupSittings([at(2), t0], 24)).toEqual([{ start: t0, last: at(2), count: 2 }]);
    // 23h59 after the start is the same sitting; exactly 24h opens a new one.
    expect(groupSittings([t0, at(23.9)], 24)).toHaveLength(1);
    expect(groupSittings([t0, at(24)], 24)).toHaveLength(2);
    // The window runs from the START, not the previous result: t0, +20h, +30h is two sittings.
    expect(groupSittings([t0, at(20), at(30)], 24)).toEqual([
      { start: t0, last: at(20), count: 2 },
      { start: at(30), last: at(30), count: 1 },
    ]);
  });

  it("pins the cooldown", () => {
    expect(status([], t0)).toEqual({ availableNow: true, nextAvailableAt: null });
    expect(status([t0], at(0))).toEqual({ availableNow: true, nextAvailableAt: null });
    expect(status([t0, at(2)], at(2))).toEqual({ availableNow: true, nextAvailableAt: null }); // same sitting
    const next = new Date(at(2).getTime() + 14 * 86_400_000);
    expect(status([t0, at(2)], at(30))).toEqual({ availableNow: false, nextAvailableAt: next.toISOString() });
    expect(status([t0, at(2)], new Date(next.getTime() - 1)).availableNow).toBe(false);
    expect(status([t0, at(2)], next)).toEqual({ availableNow: true, nextAvailableAt: null });
    // A later sitting resets the clock from its own last result.
    const second = new Date(t0.getTime() + 20 * 86_400_000);
    expect(status([t0, second], new Date(second.getTime() + 3 * 86_400_000)).availableNow).toBe(false);
  });
});
