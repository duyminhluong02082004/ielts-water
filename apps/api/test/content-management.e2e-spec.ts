import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { HttpExceptionFilter } from "../src/common/filters/http-exception.filter";
import { EMAIL_PROVIDER, type EmailProvider } from "../src/messaging/email-provider";
import { contentSlugFor } from "../src/content-visibility/content-visibility.service";
import { keepVisibility } from "../src/scripts/seed-visibility";
import { withinGrace, DRAFT_GRACE_MS } from "../src/content-visibility/content-visibility.service";
import { auditLabel } from "../src/admin/audit-labels";
import { BulkContentStatusSchema, ListContentQuerySchema, SetContentStatusSchema } from "../src/admin/admin.schema";

// ---- pure rules ----------------------------------------------------------------

describe("content visibility rules (ADM-02)", () => {
  it("maps an attempt's lessonId to the authored item", () => {
    expect(contentSlugFor("LISTENING", "listening-x:section-2")).toBe("listening-x");
    expect(contentSlugFor("LISTENING", "listening-x")).toBe("listening-x");
    expect(contentSlugFor("SPEAKING", "spk-live-01")).toBe("spk-mock-01");
    expect(contentSlugFor("SPEAKING", "spk-p1-hometown")).toBe("spk-p1-hometown");
    expect(contentSlugFor("WRITING", "wrt-t2-a")).toBe("wrt-t2-a");
  });

  it("validates the admin request shapes strictly", () => {
    expect(ListContentQuerySchema.parse({}).skill).toBe("READING");
    expect(ListContentQuerySchema.safeParse({ skill: "BOXING" }).success).toBe(false);
    expect(ListContentQuerySchema.safeParse({ extra: 1 }).success).toBe(false);
    expect(SetContentStatusSchema.safeParse({ status: "DRAFT" }).success).toBe(false);
    expect(SetContentStatusSchema.safeParse({ status: "HIDDEN" }).success).toBe(true);
    expect(BulkContentStatusSchema.safeParse({ ids: [], status: "HIDDEN" }).success).toBe(false);
    expect(BulkContentStatusSchema.safeParse({ ids: ["a", "a"], status: "HIDDEN" }).success).toBe(false);
    expect(BulkContentStatusSchema.safeParse({ ids: ["a", "b"], status: "ARCHIVED", reason: "x" }).success).toBe(true);
  });

  it("bounds a client's startedAt claim to the grace window", () => {
    const hiddenAt = new Date("2026-12-05T10:00:00Z");
    const state = { status: "HIDDEN" as const, hiddenAt };
    const now = new Date(hiddenAt.getTime() + 3_600_000);
    expect(withinGrace(state, new Date(hiddenAt.getTime() - 60_000), now)).toBe(true);
    expect(withinGrace(state, new Date(hiddenAt.getTime() + 1), now)).toBe(false); // after the hide
    expect(withinGrace(state, new Date(hiddenAt.getTime() - DRAFT_GRACE_MS - 1), now)).toBe(false); // older than the window
    expect(withinGrace(state, new Date(now.getTime() + 1000), now)).toBe(false); // in the future
    expect(withinGrace(state, new Date(hiddenAt.getTime() - 60_000), new Date(hiddenAt.getTime() + DRAFT_GRACE_MS + 1))).toBe(false); // window over
    expect(withinGrace({ status: "HIDDEN", hiddenAt: null }, new Date(0), now)).toBe(false); // no hide time, no window
    expect(withinGrace({ status: "DRAFT", hiddenAt }, new Date(hiddenAt.getTime() - 60_000), now)).toBe(false); // a draft has no window
  });

  it("carries status and hiddenAt through a re-seed (the seeds use keepVisibility)", () => {
    const hiddenAt = new Date();
    expect(keepVisibility({ status: "HIDDEN", hiddenAt })).toEqual({ status: "HIDDEN", hiddenAt });
    expect(keepVisibility({ status: "ARCHIVED", hiddenAt: null })).toEqual({ status: "ARCHIVED", hiddenAt: null });
    expect(keepVisibility(null)).toEqual({});
    expect(keepVisibility(undefined)).toEqual({});
  });

  it("has Vietnamese audit labels for every content action", () => {
    expect(auditLabel("content.published")).toBe("Hiển thị nội dung cho học viên");
    expect(auditLabel("content.hidden")).toBe("Ẩn nội dung khỏi học viên");
    expect(auditLabel("content.archived")).toBe("Lưu trữ nội dung");
  });
});

// ---- against a real database ----------------------------------------------------

const DATABASE_URL = process.env.TEST_DATABASE_URL;

describe.skipIf(!DATABASE_URL)("admin content management (ADM-02, real database)", () => {
  const provider: EmailProvider = { send: async () => undefined };
  let app: INestApplication;
  let prisma: import("../src/prisma/prisma.service").PrismaService;
  const original = { DATABASE_URL: process.env.DATABASE_URL, AUTH_EMAIL_VERIFICATION: process.env.AUTH_EMAIL_VERIFICATION };
  const http = () => request(app.getHttpServer());
  const stamp = Date.now();
  const origin = "http://localhost:3000";
  const keys = ["admin", "learner", "other", "moderator"] as const;
  type Key = (typeof keys)[number];
  const cookies = {} as Record<Key, string>;
  const ids = {} as Record<Key, string>;
  const as = (who: Key) => ({
    get: (path: string) => http().get(path).set("Cookie", cookies[who]),
    post: (path: string) => http().post(path).set("Cookie", cookies[who]).set("Origin", origin),
  });
  const anon = { get: (path: string) => http().get(path), post: (path: string) => http().post(path).set("Origin", origin) };

  const slug = {
    listening: `adm02-lis-${stamp}`,
    writing: `adm02-wrt-${stamp}`,
    topic: `spk-p1-adm02-${stamp}`,
    mock: `spk-mock-adm02-${stamp}`,
    reading: "urban-noise-demo",
  };
  const base = "/api/v1/admin/content";

  const statusOf = async (skill: string, id: string) => {
    const list = await as("admin").get(`${base}?skill=${skill}&q=${id}`).expect(200);
    return list.body.items.find((item: { id: string }) => item.id === id)?.status as string | undefined;
  };

  beforeAll(async () => {
    vi.setConfig({ testTimeout: 60_000 });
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

    for (const key of keys) {
      const email = `adm02-${key}-${stamp}@example.test`;
      const response = await http().post("/api/v1/auth/register").set("Origin", origin).send({ email, password: `adm02-password-${key}`, acceptTerms: true }).expect(201);
      cookies[key] = String(response.headers["set-cookie"]).split(";")[0];
      ids[key] = response.body.id;
    }
    await prisma.user.update({ where: { id: ids.admin }, data: { role: "ADMIN" } });
    await prisma.user.update({ where: { id: ids.moderator }, data: { role: "MODERATOR" } });

    await prisma.listeningTest.create({ data: { slug: slug.listening, title: `ADM02 Listening ${stamp}`, topic: "t", difficulty: "Band 5.0-6.5", durationMinutes: 30, source: "test" } });
    await prisma.writingTask.create({
      data: { slug: slug.writing, title: `ADM02 Writing ${stamp}`, task: 2, category: "OPINION", topic: "t", difficulty: "EASY", estimatedBand: "5.5-7.0", promptText: "p", instruction: "i", minimumWords: 250, recommendedMinutes: 40, origin: "test", author: "test" },
    });
    await prisma.speakingTopic.create({
      data: { slug: slug.topic, part: 1, title: `ADM02 Topic ${stamp}`, category: "HOMETOWN", difficulty: "EASY", estimatedBand: "5.0-6.5", description: "d", origin: "test", author: "test" },
    });
    await prisma.speakingMockTest.create({
      data: { slug: slug.mock, title: `ADM02 Mock ${stamp}`, difficulty: "EASY", estimatedBand: "5.0-6.5", part1TopicSlugs: [slug.topic], part2TopicSlug: slug.topic, part3TopicSlug: slug.topic, origin: "test", author: "test" },
    });
    await prisma.contentVisibility.deleteMany({ where: { skill: "READING", contentId: slug.reading } });
  }, 120_000);

  afterAll(async () => {
    if (prisma) {
      const all = Object.values(ids);
      await prisma.auditLog.deleteMany({ where: { OR: [{ actorId: { in: all } }, { targetId: { contains: String(stamp) } }, { targetId: `READING:${slug.reading}` }] } });
      await prisma.contentVisibility.deleteMany({ where: { skill: "READING", contentId: slug.reading } });
      await prisma.attempt.deleteMany({ where: { userId: { in: all } } });
      await prisma.speakingMockTest.deleteMany({ where: { slug: slug.mock } });
      await prisma.speakingTopic.deleteMany({ where: { slug: slug.topic } });
      await prisma.writingTask.deleteMany({ where: { slug: slug.writing } });
      await prisma.listeningTest.deleteMany({ where: { slug: slug.listening } });
      await prisma.user.deleteMany({ where: { id: { in: all } } });
    }
    await app?.close();
    process.env.DATABASE_URL = original.DATABASE_URL;
    if (original.AUTH_EMAIL_VERIFICATION === undefined) delete process.env.AUTH_EMAIL_VERIFICATION;
    else process.env.AUTH_EMAIL_VERIFICATION = original.AUTH_EMAIL_VERIFICATION;
  });

  // ---- access ----------------------------------------------------------------------

  it("keeps the admin content endpoints to ADMIN: 401 signed out, 403 for learners and moderators", async () => {
    const targets = [
      { method: "get" as const, path: base },
      { method: "post" as const, path: `${base}/LISTENING/${slug.listening}/status`, body: { status: "HIDDEN" } },
      { method: "post" as const, path: `${base}/LISTENING/bulk-status`, body: { ids: [slug.listening], status: "HIDDEN" } },
    ];
    for (const target of targets) {
      expect((await (target.method === "get" ? anon.get(target.path) : anon.post(target.path).send(target.body))).status).toBe(401);
      for (const who of ["learner", "moderator"] as const) {
        const response = target.method === "get" ? await as(who).get(target.path) : await as(who).post(target.path).send(target.body);
        expect(response.status).toBe(403);
      }
    }
    expect(await statusOf("LISTENING", slug.listening)).toBe("PUBLISHED");
  });

  // ---- listing -----------------------------------------------------------------------

  it("lists each skill with status, type, attempts and last update; filters and searches", async () => {
    const listening = await as("admin").get(`${base}?skill=LISTENING&q=${slug.listening}`).expect(200);
    expect(listening.body).toMatchObject({ skill: "LISTENING", total: 1, pageSize: 25, canArchive: false });
    expect(listening.body.items[0]).toMatchObject({ id: slug.listening, status: "PUBLISHED", statusLabel: "Đang hiển thị", attempts: { total: 0, last30Days: 0, inProgressLearners: 0 }, canArchive: false });
    expect(listening.body.items[0].updatedAt).toEqual(expect.any(String));

    const writing = await as("admin").get(`${base}?skill=WRITING&type=task2&q=${stamp}`).expect(200);
    expect(writing.body.items.map((item: { id: string }) => item.id)).toEqual([slug.writing]);
    expect((await as("admin").get(`${base}?skill=WRITING&type=task1&q=${stamp}`).expect(200)).body.total).toBe(0);

    const speaking = await as("admin").get(`${base}?skill=SPEAKING&q=${stamp}`).expect(200);
    expect(speaking.body.items.map((item: { id: string; typeLabel: string }) => [item.id, item.typeLabel]).sort()).toEqual([[slug.mock, "Thi thử"], [slug.topic, "Part 1"]].sort());
    expect((await as("admin").get(`${base}?skill=SPEAKING&type=mock&q=${stamp}`).expect(200)).body.items).toHaveLength(1);

    const reading = await as("admin").get(`${base}?skill=READING`).expect(200);
    expect(reading.body.total).toBeGreaterThanOrEqual(5);
    expect(reading.body.items.find((item: { id: string }) => item.id === slug.reading)).toMatchObject({ status: "PUBLISHED", title: expect.any(String) });
    expect((await as("admin").get(`${base}?skill=READING&status=HIDDEN&q=${slug.reading}`).expect(200)).body.total).toBe(0);

    await as("admin").get(`${base}?skill=NOPE`).expect(400);
    await as("admin").get(`${base}?page=0`).expect(400);
    await as("admin").get(`${base}?unknown=1`).expect(400);
  });

  // ---- hide / publish: DB-backed skills -------------------------------------------------

  it("hides and republishes Listening, idempotently, with one audit entry per real change", async () => {
    const hide = await as("admin").post(`${base}/LISTENING/${slug.listening}/status`).send({ status: "HIDDEN", reason: "Sai đáp án câu 3" }).expect(200);
    expect(hide.body).toMatchObject({ changed: true, from: "PUBLISHED", item: { status: "HIDDEN", statusLabel: "Đã ẩn" } });
    const again = await as("admin").post(`${base}/LISTENING/${slug.listening}/status`).send({ status: "HIDDEN" }).expect(200);
    expect(again.body.changed).toBe(false);

    const audit = await as("admin").get(`/api/v1/admin/audit?action=content.&actor=${ids.admin}`).expect(200);
    const mine = audit.body.items.filter((item: { target: { id: string } }) => item.target.id === `LISTENING:${slug.listening}`);
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ action: "content.hidden", label: "Ẩn nội dung khỏi học viên", reason: "Sai đáp án câu 3", target: { type: "CONTENT", typeLabel: "Nội dung", name: `Listening: ADM02 Listening ${stamp}` } });

    // Listening has no archive state.
    const archive = await as("admin").post(`${base}/LISTENING/${slug.listening}/status`).send({ status: "ARCHIVED" }).expect(422);
    expect(archive.body.error.code).toBe("ARCHIVE_NOT_SUPPORTED");
    await as("admin").post(`${base}/LISTENING/${slug.listening}/status`).send({ status: "DRAFT" }).expect(400);
    await as("admin").post(`${base}/LISTENING/no-such-${stamp}/status`).send({ status: "HIDDEN" }).expect(404);
    await as("admin").post(`${base}/BOXING/${slug.listening}/status`).send({ status: "HIDDEN" }).expect(400);

    expect((await as("admin").post(`${base}/LISTENING/${slug.listening}/status`).send({ status: "PUBLISHED" }).expect(200)).body).toMatchObject({ changed: true, from: "HIDDEN" });
    expect(await statusOf("LISTENING", slug.listening)).toBe("PUBLISHED");
  });

  it("archives Writing and Speaking, and the status filter and totals follow", async () => {
    await as("admin").post(`${base}/WRITING/${slug.writing}/status`).send({ status: "ARCHIVED" }).expect(200);
    const archived = await as("admin").get(`${base}?skill=WRITING&status=ARCHIVED&q=${stamp}`).expect(200);
    expect(archived.body.items.map((item: { id: string }) => item.id)).toEqual([slug.writing]);
    expect(archived.body.statusTotals.ARCHIVED).toBeGreaterThanOrEqual(1);
    // Hiding an archived item makes it hidden (taken out of the archive); publishing brings it back.
    expect((await as("admin").post(`${base}/WRITING/${slug.writing}/status`).send({ status: "HIDDEN" }).expect(200)).body.item.status).toBe("HIDDEN");
    await as("admin").post(`${base}/WRITING/${slug.writing}/status`).send({ status: "PUBLISHED" }).expect(200);
    expect(await statusOf("WRITING", slug.writing)).toBe("PUBLISHED");
  });

  it("changes several at once: one result per id, a missing id fails only itself, unchanged ones are reported", async () => {
    const response = await as("admin").post(`${base}/SPEAKING/bulk-status`).send({ ids: [slug.topic, slug.mock, `missing-${stamp}`], status: "HIDDEN", reason: "Dọn dẹp" }).expect(200);
    expect(response.body).toMatchObject({ status: "HIDDEN", changed: 2, unchanged: 0, failed: 1 });
    expect(response.body.results.find((result: { id: string }) => result.id === `missing-${stamp}`)).toMatchObject({ ok: false, error: { code: "CONTENT_NOT_FOUND" } });
    const second = await as("admin").post(`${base}/SPEAKING/bulk-status`).send({ ids: [slug.topic, slug.mock], status: "HIDDEN" }).expect(200);
    expect(second.body).toMatchObject({ changed: 0, unchanged: 2, failed: 0 });
    const audit = await prisma.auditLog.findMany({ where: { action: "content.hidden", targetId: { in: [`SPEAKING:${slug.topic}`, `SPEAKING:${slug.mock}`] } } });
    expect(audit).toHaveLength(2);
    expect(audit.every((row) => (row.metadata as { bulk?: boolean }).bulk === true)).toBe(true);
    await as("admin").post(`${base}/SPEAKING/bulk-status`).send({ ids: [], status: "HIDDEN" }).expect(400);
    await as("admin").post(`${base}/SPEAKING/bulk-status`).send({ ids: [slug.topic, slug.topic], status: "HIDDEN" }).expect(400);
    await as("admin").post(`${base}/SPEAKING/bulk-status`).send({ ids: [slug.topic, slug.mock], status: "PUBLISHED" }).expect(200);
  });

  // ---- learner side ---------------------------------------------------------------------

  it("removes hidden content from learner lists and answers a direct link with 410, but keeps it for the admin", async () => {
    const lessonIn = async (path: string, key: string) => ((await as("learner").get(path).expect(200)).body.items as { slug: string }[]).some((item) => item.slug === key);

    expect(await lessonIn("/api/v1/listening/tests?limit=100", slug.listening)).toBe(true);
    await as("admin").post(`${base}/LISTENING/bulk-status`).send({ ids: [slug.listening], status: "HIDDEN" }).expect(200);
    await as("admin").post(`${base}/WRITING/bulk-status`).send({ ids: [slug.writing], status: "ARCHIVED" }).expect(200);
    await as("admin").post(`${base}/SPEAKING/bulk-status`).send({ ids: [slug.topic, slug.mock], status: "HIDDEN" }).expect(200);

    expect(await lessonIn("/api/v1/listening/tests?limit=100", slug.listening)).toBe(false);
    expect(await lessonIn("/api/v1/writing/tasks?limit=100", slug.writing)).toBe(false);
    expect(await lessonIn("/api/v1/speaking/topics?limit=100", slug.topic)).toBe(false);
    expect(await lessonIn("/api/v1/speaking/mock-tests?limit=100", slug.mock)).toBe(false);

    for (const path of [`/api/v1/listening/tests/${slug.listening}`, `/api/v1/listening/tests/${slug.listening}/questions`, `/api/v1/listening/tests/${slug.listening}/transcript`, `/api/v1/writing/tasks/${slug.writing}`, `/api/v1/speaking/topics/${slug.topic}`, `/api/v1/speaking/mock-tests/${slug.mock}`]) {
      const anonymous = await anon.get(path);
      expect(anonymous.status, path).toBe(410);
      expect(anonymous.body.error).toMatchObject({ code: "CONTENT_HIDDEN", message: "Bài này đang tạm ẩn." });
      expect((await as("learner").get(path)).status, path).toBe(410);
    }
    // The admin previews hidden content.
    expect((await as("admin").get(`/api/v1/listening/tests/${slug.listening}`)).status).toBe(200);
    expect((await as("admin").get(`/api/v1/writing/tasks/${slug.writing}`)).status).toBe(200);
    expect((await as("admin").get(`/api/v1/speaking/topics/${slug.topic}`)).status).toBe(200);

    // The access probe the web uses.
    expect((await as("learner").get(`/api/v1/content/access/LISTENING/${slug.listening}`).expect(200)).body).toMatchObject({ status: "HIDDEN", readable: false, startable: false, preview: false, resumable: false, graceUntil: expect.any(String) });
    expect((await as("admin").get(`/api/v1/content/access/LISTENING/${slug.listening}`).expect(200)).body).toMatchObject({ status: "HIDDEN", readable: true, startable: false, preview: true, resumable: false });

    await as("admin").post(`${base}/LISTENING/bulk-status`).send({ ids: [slug.listening], status: "PUBLISHED" }).expect(200);
    await as("admin").post(`${base}/WRITING/bulk-status`).send({ ids: [slug.writing], status: "PUBLISHED" }).expect(200);
    await as("admin").post(`${base}/SPEAKING/bulk-status`).send({ ids: [slug.topic, slug.mock], status: "PUBLISHED" }).expect(200);
    expect(await lessonIn("/api/v1/listening/tests?limit=100", slug.listening)).toBe(true);
    expect((await as("learner").get(`/api/v1/listening/tests/${slug.listening}`)).status).toBe(200);
  });

  it("refuses a new attempt on hidden content in every skill, while a replay, saves and history keep working", async () => {
    const start = (who: Key, skill: string, lessonId: string, clientRef?: string) => as(who).post("/api/v1/attempts").send({ skill, mode: "EXAM", contentRef: { lessonId }, ...(clientRef ? { clientRef } : {}) });

    // The learner starts one attempt on each, then admin hides everything.
    const attempts: Record<string, string> = {};
    for (const [skill, lessonId] of [["LISTENING", slug.listening], ["WRITING", slug.writing], ["SPEAKING", slug.topic], ["READING", slug.reading]] as const) {
      const created = await start("learner", skill, lessonId, `ref-${skill}-${stamp}`).expect(201);
      attempts[skill] = created.body.id;
    }
    await as("admin").post(`${base}/LISTENING/bulk-status`).send({ ids: [slug.listening], status: "HIDDEN" }).expect(200);
    await as("admin").post(`${base}/WRITING/bulk-status`).send({ ids: [slug.writing], status: "ARCHIVED" }).expect(200);
    await as("admin").post(`${base}/SPEAKING/bulk-status`).send({ ids: [slug.topic], status: "HIDDEN" }).expect(200);
    await as("admin").post(`${base}/READING/bulk-status`).send({ ids: [slug.reading], status: "HIDDEN" }).expect(200);

    // The admin list counts the learner's open draft on each.
    for (const [skill, id] of [["LISTENING", slug.listening], ["WRITING", slug.writing], ["SPEAKING", slug.topic], ["READING", slug.reading]] as const) {
      const row = (await as("admin").get(`${base}?skill=${skill}&q=${id}`).expect(200)).body.items.find((item: { id: string }) => item.id === id);
      expect(row.attempts.total, skill).toBeGreaterThanOrEqual(1);
      expect(row.attempts.last30Days, skill).toBeGreaterThanOrEqual(1);
      expect(row.attempts.inProgressLearners, skill).toBeGreaterThanOrEqual(1);
    }

    // A NEW attempt (another learner, or the same without the replayed clientRef) is refused with a friendly message.
    for (const [skill, lessonId, code] of [["LISTENING", slug.listening, 410], ["WRITING", slug.writing, 410], ["SPEAKING", slug.topic, 410], ["READING", slug.reading, 410]] as const) {
      const refused = await start("other", skill, lessonId);
      expect(refused.status, skill).toBe(code);
      expect(refused.body.error, skill).toMatchObject({ code: "CONTENT_HIDDEN", message: "Bài này đang tạm ẩn." });
      expect((await start("learner", skill, lessonId)).status, `${skill} second attempt`).toBe(410);
    }
    expect(await prisma.attempt.count({ where: { userId: ids.other } })).toBe(0);

    // The learner's own draft replays idempotently (same clientRef), saves and submits.
    const replay = await start("learner", "LISTENING", slug.listening, `ref-LISTENING-${stamp}`).expect(201);
    expect(replay.body.id).toBe(attempts.LISTENING);
    await as("learner").post("/api/v1/attempts").send({}).expect(400);
    const patched = await http().patch(`/api/v1/attempts/${attempts.WRITING}`).set("Cookie", cookies.learner).set("Origin", origin).send({ draftState: { text: "hello" } });
    expect(patched.status).toBe(200);
    const submitted = await as("learner").post(`/api/v1/attempts/${attempts.WRITING}/submit`).send({ submittedAt: new Date().toISOString(), responses: [{ responseType: "ESSAY", userAnswer: "My essay" }], timeSpentSeconds: 60 });
    expect(submitted.status).toBe(200);
    expect(submitted.body.status).toBe("SUBMITTED");

    // History and review of a hidden item stay readable for the learner who did it; not for someone who did not.
    expect((await as("learner").get(`/api/v1/attempts/${attempts.WRITING}`).expect(200)).body.contentRef.lessonId).toBe(slug.writing);
    expect((await as("learner").get("/api/v1/attempts?skill=LISTENING").expect(200)).body.items.some((item: { id: string }) => item.id === attempts.LISTENING)).toBe(true);
    // The learner's open draft can be resumed; the one who only has history cannot start anew.
    expect((await as("learner").get(`/api/v1/content/access/LISTENING/${slug.listening}`).expect(200)).body).toMatchObject({ status: "HIDDEN", readable: true, startable: false, preview: false, resumable: true });
    expect((await as("learner").get(`/api/v1/content/access/WRITING/${slug.writing}`).expect(200)).body).toMatchObject({ readable: true, startable: false, resumable: false });
    for (const path of [`/api/v1/listening/tests/${slug.listening}`, `/api/v1/listening/tests/${slug.listening}/transcript`, `/api/v1/writing/tasks/${slug.writing}`, `/api/v1/speaking/topics/${slug.topic}`]) {
      expect((await as("learner").get(path)).status, path).toBe(200);
      expect((await as("other").get(path)).status, path).toBe(410);
      expect((await anon.get(path)).status, path).toBe(410);
    }

    for (const [skill, id] of [["LISTENING", slug.listening], ["WRITING", slug.writing], ["SPEAKING", slug.topic], ["READING", slug.reading]] as const) {
      await as("admin").post(`${base}/${skill}/bulk-status`).send({ ids: [id], status: "PUBLISHED" }).expect(200);
    }
    expect((await start("other", "WRITING", slug.writing)).status).toBe(201);
  });

  it("treats a draft as not found, never as hidden, and never lets anyone but the admin read it", async () => {
    await prisma.writingTask.update({ where: { slug: slug.writing }, data: { status: "DRAFT" } });
    const path = `/api/v1/writing/tasks/${slug.writing}`;
    expect((await anon.get(path)).status).toBe(404);
    // Even a learner with an attempt: a draft was never released, so there is no history to protect.
    expect((await as("learner").get(path)).status).toBe(404);
    expect((await as("admin").get(path)).status).toBe(200);
    expect((await as("other").post("/api/v1/attempts").send({ skill: "WRITING", mode: "EXAM", contentRef: { lessonId: slug.writing } })).status).toBe(404);
    expect((await as("learner").get(`/api/v1/content/access/WRITING/${slug.writing}`).expect(200)).body).toEqual({ status: null, readable: true, startable: true, preview: false, resumable: false, studyable: false, graceUntil: null, graceStartMarker: null });
    // ...the very same answer as for a slug that does not exist, so a probe cannot tell them apart.
    expect((await as("learner").get(`/api/v1/content/access/WRITING/no-such-${stamp}`).expect(200)).body).toEqual((await as("learner").get(`/api/v1/content/access/WRITING/${slug.writing}`).expect(200)).body);
    // Publishing a draft is allowed; "Ẩn" on a draft leaves it a draft.
    expect((await as("admin").post(`${base}/WRITING/${slug.writing}/status`).send({ status: "HIDDEN" }).expect(200)).body).toMatchObject({ changed: false, item: { status: "DRAFT", statusLabel: "Bản nháp" } });
    await as("admin").post(`${base}/WRITING/${slug.writing}/status`).send({ status: "PUBLISHED" }).expect(200);
  });

  // ---- reading: the override table ----------------------------------------------------------

  it("hides a Reading lesson through the override table: lists, direct reads, checks, admin preview and history", async () => {
    const lessons = async (who: Key | null) => ((await (who ? as(who).get("/api/v1/reading/lessons") : anon.get("/api/v1/reading/lessons"))).body as { slug: string }[]).map((lesson) => lesson.slug);
    expect(await lessons("learner")).toContain(slug.reading);
    expect((await anon.get("/api/v1/content/hidden-reading").expect(200)).body.slugs).not.toContain(slug.reading);

    const hide = await as("admin").post(`${base}/READING/${slug.reading}/status`).send({ status: "HIDDEN", reason: "Đang sửa đáp án" }).expect(200);
    expect(hide.body).toMatchObject({ changed: true, from: "PUBLISHED", item: { status: "HIDDEN", canArchive: false } });
    expect((await as("admin").post(`${base}/READING/${slug.reading}/status`).send({ status: "HIDDEN" }).expect(200)).body.changed).toBe(false);
    expect(await prisma.contentVisibility.count({ where: { skill: "READING", contentId: slug.reading } })).toBe(1);
    expect((await as("admin").post(`${base}/READING/${slug.reading}/status`).send({ status: "ARCHIVED" }).expect(422)).body.error.code).toBe("ARCHIVE_NOT_SUPPORTED");
    expect((await as("admin").post(`${base}/READING/not-a-lesson/status`).send({ status: "HIDDEN" }).expect(404)).body.error.code).toBe("CONTENT_NOT_FOUND");

    expect(await lessons(null)).not.toContain(slug.reading);
    expect(await lessons("learner")).not.toContain(slug.reading);
    expect((await anon.get("/api/v1/content/hidden-reading").expect(200)).body.slugs).toContain(slug.reading);
    expect((await anon.get(`/api/v1/reading/lessons/${slug.reading}`)).status).toBe(410);
    expect((await anon.post(`/api/v1/reading/lessons/${slug.reading}/check`).send({ answers: {} })).status).toBe(410);
    expect((await as("admin").get(`/api/v1/reading/lessons/${slug.reading}`)).status).toBe(200);
    expect((await as("admin").get("/api/v1/reading/lessons/not-a-lesson")).status).toBe(404);

    // The learner who sat it before keeps reading and checking it; one who did not cannot.
    await prisma.attempt.create({ data: { userId: ids.learner, skill: "READING", mode: "PRACTICE", status: "SUBMITTED", lessonId: slug.reading, startedAt: new Date(), submittedAt: new Date() } });
    expect((await as("learner").get(`/api/v1/reading/lessons/${slug.reading}`)).status).toBe(200);
    expect((await as("other").get(`/api/v1/reading/lessons/${slug.reading}`)).status).toBe(410);

    const listed = await as("admin").get(`${base}?skill=READING&status=HIDDEN`).expect(200);
    expect(listed.body.items.map((item: { id: string }) => item.id)).toContain(slug.reading);

    expect((await as("admin").post(`${base}/READING/${slug.reading}/status`).send({ status: "PUBLISHED" }).expect(200)).body).toMatchObject({ changed: true, from: "HIDDEN", item: { status: "PUBLISHED" } });
    expect(await lessons("learner")).toContain(slug.reading);
    expect((await anon.get(`/api/v1/reading/lessons/${slug.reading}`)).status).toBe(200);
    // The row is kept (who and why), only no longer hidden.
    expect(await prisma.contentVisibility.findFirst({ where: { skill: "READING", contentId: slug.reading }, select: { hidden: true, updatedById: true } })).toEqual({ hidden: false, updatedById: ids.admin });
  });

  // ---- grace window for drafts kept on the learner's device ------------------------------------

  it("accepts, for 24 h after a hide, an attempt whose draft began BEFORE it; refuses later starts, expired windows and admin previews", async () => {
    const start = (who: Key, skill: string, lessonId: string, startedAt: Date | string) =>
      as(who).post("/api/v1/attempts").send({ skill, mode: "EXAM", contentRef: { lessonId }, startedAt: new Date(startedAt).toISOString() });
    const beforeHide = new Date(Date.now() - 60_000);

    // The learner began Listening, Writing and Reading drafts on their device; then admin hides all three.
    await as("admin").post(`${base}/LISTENING/${slug.listening}/status`).send({ status: "HIDDEN" }).expect(200);
    await as("admin").post(`${base}/WRITING/${slug.writing}/status`).send({ status: "HIDDEN" }).expect(200);
    await as("admin").post(`${base}/READING/${slug.reading}/status`).send({ status: "HIDDEN" }).expect(200);
    const row = await prisma.listeningTest.findUniqueOrThrow({ where: { slug: slug.listening }, select: { hiddenAt: true } });
    expect(row.hiddenAt).toBeInstanceOf(Date);

    for (const [skill, lessonId] of [["LISTENING", slug.listening], ["WRITING", slug.writing], ["READING", slug.reading]] as const) {
      // begun before the hide: accepted, submittable, and it is then their own history
      const created = await start("other", skill, lessonId, beforeHide).expect(201);
      const submitted = await as("other").post(`/api/v1/attempts/${created.body.id}/submit`).send({ submittedAt: new Date().toISOString(), responses: skill === "WRITING" ? [{ responseType: "ESSAY", userAnswer: "late essay" }] : [] });
      expect(submitted.status, skill).toBe(200);
      // begun after the hide: refused
      expect((await start("other", skill, lessonId, new Date(Date.now() + 1000))).status, `${skill} after the hide`).toBe(410);
      // no startedAt claim at all: refused
      expect((await as("other").post("/api/v1/attempts").send({ skill, mode: "EXAM", contentRef: { lessonId } })).status, `${skill} without startedAt`).toBe(410);
      // an admin preview is not a start: nothing an admin opens on hidden content is saved
      expect((await as("admin").post("/api/v1/attempts").send({ skill, mode: "EXAM", contentRef: { lessonId } })).status, `${skill} admin`).toBe(410);
    }

    // The same claim opens the content to a device that has the draft, and only inside the window.
    const claim = `?draftStartedAt=${encodeURIComponent(beforeHide.toISOString())}`;
    expect((await anon.get(`/api/v1/listening/tests/${slug.listening}${claim}`)).status).toBe(200);
    expect((await anon.get(`/api/v1/writing/tasks/${slug.writing}${claim}`)).status).toBe(200);
    expect((await anon.get(`/api/v1/reading/lessons/${slug.reading}${claim}`)).status).toBe(200);
    expect((await anon.get(`/api/v1/listening/tests/${slug.listening}?draftStartedAt=${encodeURIComponent(new Date(Date.now() + 5000).toISOString())}`)).status).toBe(410);
    // Reading check (mobile): marked with a draft begun before the hide, refused without one or with a later one.
    expect((await anon.post(`/api/v1/reading/lessons/${slug.reading}/check`).send({ answers: {}, startedAt: beforeHide.toISOString() })).status).toBe(410);
    expect((await as("moderator").post(`/api/v1/reading/lessons/${slug.reading}/check`).send({ answers: {}, startedAt: beforeHide.toISOString() })).status).toBe(200);
    expect((await as("moderator").post(`/api/v1/reading/lessons/${slug.reading}/check`).send({ answers: {}, startedAt: new Date(Date.now() + 5000).toISOString() })).status).toBe(410);
    expect((await anon.post(`/api/v1/reading/lessons/${slug.reading}/check`).send({ answers: {} })).status).toBe(410);
    // The late attempt gave that learner (only) their own review of the content.
    expect((await as("other").get(`/api/v1/listening/tests/${slug.listening}`)).status).toBe(200);

    // Outside the window (hidden more than 24 h ago) the same early draft is refused.
    const old = new Date(Date.now() - 25 * 3_600_000);
    await prisma.listeningTest.update({ where: { slug: slug.listening }, data: { hiddenAt: old } });
    await prisma.contentVisibility.updateMany({ where: { skill: "READING", contentId: slug.reading }, data: { hiddenAt: old } });
    expect((await start("learner", "LISTENING", slug.listening, new Date(old.getTime() - 60_000))).status).toBe(410);
    expect((await start("learner", "READING", slug.reading, new Date(old.getTime() - 60_000))).status).toBe(410);
    expect((await as("moderator").post(`/api/v1/reading/lessons/${slug.reading}/check`).send({ answers: {}, startedAt: new Date(old.getTime() - 60_000).toISOString() })).status).toBe(410);

    // Showing it again clears the window.
    await as("admin").post(`${base}/LISTENING/${slug.listening}/status`).send({ status: "PUBLISHED" }).expect(200);
    expect((await prisma.listeningTest.findUniqueOrThrow({ where: { slug: slug.listening }, select: { hiddenAt: true } })).hiddenAt).toBeNull();
    await as("admin").post(`${base}/WRITING/${slug.writing}/status`).send({ status: "PUBLISHED" }).expect(200);
    await as("admin").post(`${base}/READING/${slug.reading}/status`).send({ status: "PUBLISHED" }).expect(200);
  });

  // ---- progress -------------------------------------------------------------------------------

  it("keeps a learner's own completions and titles in Progress when the item is hidden, without inflating the totals", async () => {
    const attempt = await prisma.attempt.create({ data: { userId: ids.learner, skill: "WRITING", mode: "EXAM", status: "SUBMITTED", lessonId: slug.writing, startedAt: new Date(), submittedAt: new Date(), timeSpentSeconds: 60 } });
    await prisma.attemptResponse.create({ data: { attemptId: attempt.id, responseType: "ESSAY", userAnswer: "word ".repeat(300) } });
    const overview = async (who: Key) => (await as(who).get("/api/v1/progress").expect(200)).body.skills.writing as { completedTasks: number; totalTasks: number };
    const visibleLearner = await overview("learner");
    const visibleOther = await overview("moderator");
    await as("admin").post(`${base}/WRITING/${slug.writing}/status`).send({ status: "HIDDEN" }).expect(200);
    const hiddenLearner = await overview("learner");
    const hiddenOther = await overview("moderator");
    // The learner who did it: still completed, still counted on both sides.
    expect(hiddenLearner.completedTasks).toBe(visibleLearner.completedTasks);
    expect(hiddenLearner.totalTasks).toBe(visibleLearner.totalTasks);
    // Someone who did not: the hidden task leaves the denominator.
    expect(hiddenOther.totalTasks).toBe(visibleOther.totalTasks - 1);
    const history = (await as("learner").get("/api/v1/progress/history?limit=50").expect(200)).body.items as { lessonId: string; title: string }[];
    expect(history.find((item) => item.lessonId === slug.writing)?.title).toBe(`ADM02 Writing ${stamp}`);
    await as("admin").post(`${base}/WRITING/${slug.writing}/status`).send({ status: "PUBLISHED" }).expect(200);
  });

  // ---- access probe, per skill ------------------------------------------------------------------

  it("answers the access probe for a DRAFT exactly like an unknown slug in every skill, and reports studyable / resumable", async () => {
    const drafts: [string, string][] = [["LISTENING", slug.listening], ["WRITING", slug.writing], ["SPEAKING", slug.topic], ["SPEAKING", slug.mock]];
    await prisma.listeningTest.update({ where: { slug: slug.listening }, data: { status: "DRAFT" } });
    await prisma.writingTask.update({ where: { slug: slug.writing }, data: { status: "DRAFT" } });
    await prisma.speakingTopic.update({ where: { slug: slug.topic }, data: { status: "DRAFT" } });
    await prisma.speakingMockTest.update({ where: { slug: slug.mock }, data: { status: "DRAFT" } });
    for (const [skill, id] of drafts) {
      const probe = async (who: Key | null, key: string) => (await (who ? as(who).get(`/api/v1/content/access/${skill}/${key}`) : anon.get(`/api/v1/content/access/${skill}/${key}`)).expect(200)).body;
      for (const who of ["learner", null] as const) expect(await probe(who, id), `${skill} ${who}`).toEqual(await probe(who, `unknown-${stamp}`));
      // The admin sees it as it is: a read-only preview.
      expect(await probe("admin", id)).toMatchObject({ status: "DRAFT", startable: false, preview: true });
    }
    for (const [skill, id] of drafts) await as("admin").post(`${base}/${skill}/${id}/status`).send({ status: "PUBLISHED" }).expect(200);

    // studyable: a finished attempt; resumable: one in progress. Neither makes a hidden item startable.
    await prisma.attempt.deleteMany({ where: { userId: ids.moderator } });
    await as("admin").post(`${base}/READING/${slug.reading}/status`).send({ status: "HIDDEN" }).expect(200);
    const reading = async () => (await as("moderator").get(`/api/v1/content/access/READING/${slug.reading}`).expect(200)).body;
    expect(await reading()).toMatchObject({ status: "HIDDEN", startable: false, studyable: false, resumable: false });
    await prisma.attempt.create({ data: { userId: ids.moderator, skill: "READING", mode: "PRACTICE", status: "SUBMITTED", lessonId: slug.reading, startedAt: new Date(), submittedAt: new Date() } });
    expect(await reading()).toMatchObject({ readable: true, startable: false, studyable: true, resumable: false });
    await prisma.attempt.create({ data: { userId: ids.moderator, skill: "READING", mode: "PRACTICE", status: "IN_PROGRESS", lessonId: slug.reading, startedAt: new Date() } });
    expect(await reading()).toMatchObject({ startable: false, studyable: true, resumable: true });
    await prisma.attempt.deleteMany({ where: { userId: ids.moderator } });
    await as("admin").post(`${base}/READING/${slug.reading}/status`).send({ status: "PUBLISHED" }).expect(200);
  });

  it("applies a bulk change in one transaction and audits the status each row really moved from", async () => {
    await as("admin").post(`${base}/SPEAKING/${slug.mock}/status`).send({ status: "ARCHIVED" }).expect(200);
    const response = await as("admin").post(`${base}/SPEAKING/bulk-status`).send({ ids: [slug.topic, slug.mock], status: "HIDDEN" }).expect(200);
    expect(response.body).toMatchObject({ changed: 2, unchanged: 0, failed: 0 });
    const audit = await prisma.auditLog.findMany({ where: { action: "content.hidden", targetId: { in: [`SPEAKING:${slug.topic}`, `SPEAKING:${slug.mock}`] } }, orderBy: { createdAt: "desc" }, take: 2 });
    const from = Object.fromEntries(audit.map((row) => [row.targetId, (row.metadata as { from: string }).from]));
    expect(from).toEqual({ [`SPEAKING:${slug.topic}`]: "PUBLISHED", [`SPEAKING:${slug.mock}`]: "ARCHIVED" });
    // hiddenAt: set when the topic left PUBLISHED, kept (not reset) for the archived one
    expect((await prisma.speakingTopic.findUniqueOrThrow({ where: { slug: slug.topic }, select: { hiddenAt: true } })).hiddenAt).toBeInstanceOf(Date);
    await as("admin").post(`${base}/SPEAKING/bulk-status`).send({ ids: [slug.topic, slug.mock], status: "PUBLISHED" }).expect(200);
  });

  it("never archives a draft, and keeps the paraphrase maps of a hidden Reading lesson behind the same rule", async () => {
    await prisma.writingTask.update({ where: { slug: slug.writing }, data: { status: "DRAFT" } });
    const single = await as("admin").post(`${base}/WRITING/${slug.writing}/status`).send({ status: "ARCHIVED" }).expect(422);
    expect(single.body.error.code).toBe("DRAFT_CANNOT_ARCHIVE");
    const bulk = await as("admin").post(`${base}/WRITING/bulk-status`).send({ ids: [slug.writing], status: "ARCHIVED" }).expect(200);
    expect(bulk.body).toMatchObject({ changed: 0, failed: 1 });
    expect(bulk.body.results[0].error.code).toBe("DRAFT_CANNOT_ARCHIVE");
    expect((await prisma.writingTask.findUniqueOrThrow({ where: { slug: slug.writing }, select: { status: true } })).status).toBe("DRAFT");
    await as("admin").post(`${base}/WRITING/${slug.writing}/status`).send({ status: "PUBLISHED" }).expect(200);

    const maps = `/api/v1/reading/lessons/${slug.reading}/paraphrase-maps`;
    expect((await anon.get(maps)).status).toBe(200);
    await as("admin").post(`${base}/READING/${slug.reading}/status`).send({ status: "HIDDEN" }).expect(200);
    expect((await anon.get(maps)).status).toBe(410);
    expect((await as("moderator").get(maps)).status).toBe(410);
    expect((await as("admin").get(maps)).status).toBe(200);
    expect((await as("moderator").post(`/api/v1/reading/lessons/${slug.reading}/questions/1/paraphrase-map`).send({})).status).toBe(410);
    await as("admin").post(`${base}/READING/${slug.reading}/status`).send({ status: "PUBLISHED" }).expect(200);
  });

  it("submits an attempt once even when two submits race: the loser gets the finished attempt, never a 500 or duplicate answers", async () => {
    const created = await as("learner").post("/api/v1/attempts").send({ skill: "WRITING", mode: "EXAM", contentRef: { lessonId: slug.writing }, clientRef: `race-${stamp}` }).expect(201);
    const body = { submittedAt: new Date().toISOString(), responses: [{ responseType: "ESSAY", userAnswer: "racing essay" }] };
    const results = await Promise.all([1, 2, 3, 4].map(() => as("learner").post(`/api/v1/attempts/${created.body.id}/submit`).send(body)));
    expect(results.map((result) => result.status)).toEqual([200, 200, 200, 200]);
    expect(results.every((result) => result.body.status === "SUBMITTED")).toBe(true);
    expect(await prisma.attemptResponse.count({ where: { attemptId: created.body.id } })).toBe(1);
    // Someone else's attempt is still a 404, and a later submit is the same answer.
    expect((await as("other").post(`/api/v1/attempts/${created.body.id}/submit`).send(body)).status).toBe(404);
    expect((await as("learner").post(`/api/v1/attempts/${created.body.id}/submit`).send(body)).status).toBe(200);
  });

  it("answers a non-UUID attempt id with 404 on every attempt route (a browser-local id is not a server error)", async () => {
    const bad = "wsub-123-abc";
    expect((await as("learner").get(`/api/v1/attempts/${bad}`)).status).toBe(404);
    expect((await http().patch(`/api/v1/attempts/${bad}`).set("Cookie", cookies.learner).set("Origin", origin).send({ timeSpentSeconds: 1 })).status).toBe(404);
    expect((await as("learner").post(`/api/v1/attempts/${bad}/submit`).send({ submittedAt: new Date().toISOString(), responses: [] })).status).toBe(404);
    // a well-formed but unknown id is the same 404
    expect((await as("learner").get("/api/v1/attempts/0192f3a4-0000-7000-8000-0000000000aa")).status).toBe(404);
  });

  // ---- audit ---------------------------------------------------------------------------------

  it("shows a person's name for a user target in the audit feed, and a content title for a content change", async () => {
    await as("admin").post(`/api/v1/admin/users/${ids.other}/role`).send({ role: "TEACHER", reason: "kiểm thử hiển thị tên" }).expect(200);
    await prisma.user.update({ where: { id: ids.other }, data: { displayName: `Người Kiểm Thử ${stamp}` } });
    const feed = await as("admin").get(`/api/v1/admin/audit?target=${ids.other}`).expect(200);
    expect(feed.body.items[0].target).toMatchObject({ type: "USER", typeLabel: "Người dùng", userId: ids.other, name: `Người Kiểm Thử ${stamp}` });
    const content = await as("admin").get("/api/v1/admin/audit?action=content.").expect(200);
    expect(content.body.items.length).toBeGreaterThan(0);
    expect(content.body.items.every((item: { target: { name: string | null } }) => typeof item.target.name === "string")).toBe(true);
  });
});
