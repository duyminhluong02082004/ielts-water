import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { HttpExceptionFilter } from "../src/common/filters/http-exception.filter";
import { EMAIL_PROVIDER, type EmailProvider } from "../src/messaging/email-provider";
import { describeItem, draftJournal, evaluateAchievements, formatDuration, type AchievementFacts, type JournalItem } from "../src/community/achievements.rules";
import { dayKey } from "../src/progress/progress-rules";

const NO_BANDS: AchievementFacts["bestBand"] = { READING: null, LISTENING: null, WRITING: null, SPEAKING: null };
const item = (overrides: Partial<JournalItem>): JournalItem => ({
  skill: "LISTENING",
  title: null,
  kind: null,
  section: null,
  task: null,
  part: null,
  score: null,
  maxScore: null,
  accuracy: null,
  bandEstimate: null,
  wordCount: null,
  speakingSeconds: null,
  timeSpentSeconds: null,
  ...overrides,
});

describe("achievement rules (SOC-02)", () => {
  it("earns only what the facts reach, and keeps the evidence", () => {
    const statuses = evaluateAchievements({
      longestStreak: 4,
      completedActivities: 1,
      bestBand: { ...NO_BANDS, LISTENING: { band: 7, attemptId: "a-7" } },
      savedWords: 10,
    });
    const byKey = new Map(statuses.map((status) => [status.key, status]));
    expect(byKey.get("streak-3")?.earned).toBe(true);
    expect(byKey.get("streak-7")).toMatchObject({ earned: false, progress: { value: 4, target: 7 } });
    expect(byKey.get("first-activity")?.earned).toBe(true);
    expect(byKey.get("listening-band-7")).toMatchObject({ earned: true, attemptId: "a-7" });
    expect(byKey.get("listening-band-8")).toMatchObject({ earned: false, attemptId: null });
    expect(byKey.get("reading-band-6")?.earned).toBe(false);
    expect(byKey.get("words-50")).toMatchObject({ earned: false, progress: { value: 10, target: 50 } });
  });

  it("drafts a journal from facts and leaves the reflection to the learner", () => {
    const draft = draftJournal({
      date: "2026-10-26",
      timeZone: "Asia/Ho_Chi_Minh",
      activities: 2,
      studySeconds: 3900,
      items: [
        item({ skill: "LISTENING", title: "Community centre", score: 28, maxScore: 40, bandEstimate: 6.5 }),
        item({ skill: "WRITING", task: 2, wordCount: 280 }),
      ],
    });
    expect(draft).toContain("Nhật ký học ngày 26/10/2026");
    expect(draft).toContain("- Listening · Community centre: 28/40 câu đúng, band 6.5");
    expect(draft).toContain("- Writing · Task 2: 280 từ");
    expect(draft).toContain("Tổng thời gian học: 1 giờ 5 phút.");
    expect(draft.trimEnd().endsWith("Điều mình rút ra:")).toBe(true);
    expect(describeItem(item({ skill: "SPEAKING", part: 1, speakingSeconds: 150 }))).toBe("Speaking · Part 1: nói 3 phút");
    expect(formatDuration(45)).toBe("45 giây");
  });
});

/**
 * Against a real database: achievements come from stored results, can be
 * shared once and only when earned; a journal entry needs real activity on a
 * recent day and carries the server's summary. Runs only with TEST_DATABASE_URL.
 */
const DATABASE_URL = process.env.TEST_DATABASE_URL;

describe.skipIf(!DATABASE_URL)("journal and achievements (SOC-02, real database)", () => {
  const provider: EmailProvider = { send: async () => undefined };
  let app: INestApplication;
  let prisma: import("../src/prisma/prisma.service").PrismaService;
  const original = { DATABASE_URL: process.env.DATABASE_URL, AUTH_EMAIL_VERIFICATION: process.env.AUTH_EMAIL_VERIFICATION };
  const http = () => request(app.getHttpServer());
  const stamp = Date.now();
  const email = `soc2-${stamp}@example.test`;
  const TZ = "Asia/Ho_Chi_Minh";
  let cookie = "";
  let userId = "";
  const today = dayKey(new Date(), TZ);

  const post = (path: string) => http().post(path).set("Cookie", cookie).set("Origin", "http://localhost:3000");
  const get = (path: string) => http().get(path).set("Cookie", cookie);

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.AUTH_EMAIL_VERIFICATION = "optional";
    const { AppModule } = await import("../src/app.module");
    const { PrismaService } = await import("../src/prisma/prisma.service");
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EMAIL_PROVIDER).useValue(provider).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("/api/v1");
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
    prisma = app.get(PrismaService);

    const response = await http().post("/api/v1/auth/register").send({ email, password: "soc2-test-password", acceptTerms: true }).expect(201);
    cookie = String(response.headers["set-cookie"]).split(";")[0];
    userId = response.body.id;

    // A Listening full test submitted just now, band 7, as Listening stores it.
    const now = new Date();
    await prisma.attempt.create({
      data: { userId, skill: "LISTENING", mode: "EXAM", status: "SUBMITTED", lessonId: `soc2-test-${stamp}`, startedAt: new Date(now.getTime() - 1800_000), submittedAt: now, timeSpentSeconds: 1800, score: 31, maxScore: 40, bandEstimate: 7 },
    });
  }, 60_000);

  afterAll(async () => {
    await prisma?.user.deleteMany({ where: { email } });
    await app?.close();
    process.env.DATABASE_URL = original.DATABASE_URL;
    if (original.AUTH_EMAIL_VERIFICATION === undefined) delete process.env.AUTH_EMAIL_VERIFICATION;
    else process.env.AUTH_EMAIL_VERIFICATION = original.AUTH_EMAIL_VERIFICATION;
  });

  it("lists achievements from the stored results", async () => {
    await http().get("/api/v1/community/achievements").expect(401);
    const list = await get(`/api/v1/community/achievements?tz=${encodeURIComponent(TZ)}`).expect(200);
    const byKey = new Map(list.body.map((entry: { key: string }) => [entry.key, entry]));
    expect(byKey.get("listening-band-7")).toMatchObject({ earned: true, sharedPostId: null });
    expect(byKey.get("listening-band-8")).toMatchObject({ earned: false });
  });

  it("shares an earned achievement once, never an unearned one", async () => {
    const shared = await post("/api/v1/community/achievements/listening-band-7/share").send({ body: "Cuối cùng cũng 7.0!", tz: TZ }).expect(201);
    expect(shared.body).toMatchObject({ type: "ACHIEVEMENT", title: "🎧 Listening band 7", body: "Cuối cùng cũng 7.0!", attachment: { kind: "achievement", key: "listening-band-7" } });
    await post("/api/v1/community/achievements/listening-band-7/share").send({ tz: TZ }).expect(409);
    await post("/api/v1/community/achievements/listening-band-8/share").send({ tz: TZ }).expect(422);
    await post("/api/v1/community/achievements/no-such-thing/share").send({ tz: TZ }).expect(404);
    await http().patch(`/api/v1/community/posts/${shared.body.id}`).set("Cookie", cookie).set("Origin", "http://localhost:3000").send({ title: "Band 9!" }).expect(422);

    const list = await get(`/api/v1/community/achievements?tz=${encodeURIComponent(TZ)}`).expect(200);
    expect(list.body.find((entry: { key: string }) => entry.key === "listening-band-7").sharedPostId).toBe(shared.body.id);
  });

  it("refuses an achievement or an attachment written by hand", async () => {
    await post("/api/v1/community/posts").send({ type: "ACHIEVEMENT", body: "Band 9 everything" }).expect(400);
    await post("/api/v1/community/posts").send({ type: "STATUS", body: "hi", attachment: { kind: "achievement" } }).expect(400);
  });

  it("summarises today's work and drafts the entry", async () => {
    const summary = await get(`/api/v1/community/journal/summary?date=${today}&tz=${encodeURIComponent(TZ)}`).expect(200);
    expect(summary.body).toMatchObject({ date: today, activities: 1, studySeconds: 1800 });
    expect(summary.body.items[0]).toMatchObject({ skill: "LISTENING", score: 31, maxScore: 40, bandEstimate: 7 });
    expect(summary.body.items[0]).not.toHaveProperty("attemptId");
    expect(summary.body.draft).toContain("31/40 câu đúng, band 7");
  });

  it("posts a journal entry with the server's summary, only for a recent day with work", async () => {
    const entry = await post("/api/v1/community/journal").send({ date: today, tz: TZ, body: "Hôm nay nghe tốt hơn.", tags: ["listening"] }).expect(201);
    expect(entry.body).toMatchObject({ type: "JOURNAL", attachment: { kind: "journal", date: today, activities: 1 }, tags: [{ slug: "listening" }] });

    const lastWeek = new Date(Date.now() - 5 * 86_400_000);
    await post("/api/v1/community/journal").send({ date: dayKey(lastWeek, TZ), tz: TZ, body: "nothing" }).expect(422);
    await post("/api/v1/community/journal").send({ date: "2020-01-01", tz: TZ, body: "old" }).expect(422);
    await post("/api/v1/community/journal").send({ date: "2999-01-01", tz: TZ, body: "future" }).expect(422);
  });
});
