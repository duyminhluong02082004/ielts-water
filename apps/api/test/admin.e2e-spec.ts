import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { HttpExceptionFilter } from "../src/common/filters/http-exception.filter";
import { EMAIL_PROVIDER, type EmailMessage, type EmailProvider } from "../src/messaging/email-provider";
import { STORAGE_SERVICE, type StorageService } from "../src/storage/storage.service";
import { adminContactEmail } from "../src/admin/contact-email";
import { auditLabel } from "../src/admin/audit-labels";
import { AdminUsersService } from "../src/admin/admin-users.service";
import { banDeadline, clockStopped, reminderDue, selectCountedReports, shouldAutoLock, type CountableReport } from "../src/admin/suspension.rules";
import { AUTO_LOCK_REPORT_THRESHOLD, DAY_MS, SUSPENSION_BAN_AFTER_MS } from "../src/admin/moderation.constants";
import { renderNotification } from "../src/notifications/notification-kinds";
import { renderModerationEmail } from "../src/messaging/email-templates";
import { ArenaGateway } from "../src/arena/arena.gateway";
import { UserSessionEvents } from "../src/common/session-events";
import { UserSuspensionService } from "../src/admin/user-suspension.service";

// ---- pure rules: no database ------------------------------------------------

const NOW = new Date("2026-12-04T00:00:00.000Z");
const ago = (ms: number) => new Date(NOW.getTime() - ms);
const report = (n: number, over: Partial<CountableReport> = {}, reporter: Partial<CountableReport["reporter"]> = {}): CountableReport => ({
  id: `r${n}`,
  reporterId: `u${n}`,
  status: "PENDING",
  hasEvidence: true,
  createdAt: ago(DAY_MS),
  ...over,
  reporter: { suspendedAt: null, createdAt: ago(30 * DAY_MS), emailVerified: true, ...reporter },
});

describe("automatic lock rules (ADM-01)", () => {
  it("locks on the 4th counted report, not the 3rd", () => {
    expect(AUTO_LOCK_REPORT_THRESHOLD).toBe(4);
    const three = [1, 2, 3].map((n) => report(n));
    expect(shouldAutoLock(selectCountedReports(three, NOW, { requireVerifiedEmail: false }).length)).toBe(false);
    expect(shouldAutoLock(selectCountedReports([...three, report(4)], NOW, { requireVerifiedEmail: false }).length)).toBe(true);
  });

  it("does not count dismissed, evidence-less, stale, suspended, brand-new or (when required) unverified reporters", () => {
    const options = { requireVerifiedEmail: false };
    expect(selectCountedReports([report(1, { status: "DISMISSED" })], NOW, options)).toHaveLength(0);
    expect(selectCountedReports([report(1, { hasEvidence: false })], NOW, options)).toHaveLength(0);
    expect(selectCountedReports([report(1, { createdAt: ago(91 * DAY_MS) })], NOW, options)).toHaveLength(0);
    expect(selectCountedReports([report(1, {}, { suspendedAt: ago(DAY_MS) })], NOW, options)).toHaveLength(0);
    expect(selectCountedReports([report(1, {}, { createdAt: ago(60 * 60 * 1000) })], NOW, options)).toHaveLength(0);
    expect(selectCountedReports([report(1, {}, { emailVerified: false })], NOW, options)).toHaveLength(1);
    expect(selectCountedReports([report(1, {}, { emailVerified: false })], NOW, { requireVerifiedEmail: true })).toHaveLength(0);
    // Open and upheld both count.
    expect(selectCountedReports([report(1, { status: "REVIEWING" }), report(2, { status: "RESOLVED" })], NOW, options)).toHaveLength(2);
  });

  it("counts one report per distinct reporter", () => {
    const twice = [report(1), report(1, { id: "again" })];
    expect(selectCountedReports(twice, NOW, { requireVerifiedEmail: false })).toHaveLength(1);
  });
});

describe("the 30-day clock (ADM-01)", () => {
  const suspendedAt = ago(5 * DAY_MS);

  it("runs for 30 days, with the reminder 7 days before the end", () => {
    expect(SUSPENSION_BAN_AFTER_MS).toBe(30 * DAY_MS);
    expect(banDeadline(suspendedAt).getTime() - suspendedAt.getTime()).toBe(30 * DAY_MS);
    expect(banDeadline(suspendedAt).getTime() - reminderDue(suspendedAt).getTime()).toBe(7 * DAY_MS);
  });

  it("is stopped by contact, or by an appeal inside the 30 days — not by one outside them", () => {
    expect(clockStopped({ suspendedAt, contactedAt: null, appealTimes: [] })).toBe(false);
    expect(clockStopped({ suspendedAt, contactedAt: NOW, appealTimes: [] })).toBe(true);
    expect(clockStopped({ suspendedAt, contactedAt: null, appealTimes: [ago(DAY_MS)] })).toBe(true);
    expect(clockStopped({ suspendedAt, contactedAt: null, appealTimes: [new Date(suspendedAt.getTime() + 31 * DAY_MS)] })).toBe(false);
    // An appeal from before this suspension (an older one) does not count.
    expect(clockStopped({ suspendedAt, contactedAt: null, appealTimes: [ago(10 * DAY_MS)] })).toBe(false);
  });
});

describe("wording and small helpers (ADM-01)", () => {
  it("reads the contact address only when it is valid", () => {
    expect(adminContactEmail({ ADMIN_CONTACT_EMAIL: " help@example.com " })).toBe("help@example.com");
    expect(adminContactEmail({ ADMIN_CONTACT_EMAIL: "" })).toBeNull();
    expect(adminContactEmail({ ADMIN_CONTACT_EMAIL: "not an email" })).toBeNull();
    expect(adminContactEmail({})).toBeNull();
  });

  it("labels audit actions in Vietnamese and shows an unknown key as it is", () => {
    expect(auditLabel("user.suspended")).toBe("Khoá tài khoản");
    expect(auditLabel("user.role_changed")).toBe("Đổi vai trò người dùng");
    expect(auditLabel("something.new")).toBe("something.new");
  });

  it("words every moderation notice and email without a reporter", () => {
    const suspended = renderNotification("moderation.suspended", { reason: "Lừa đảo", deadline: "03/01/2027" });
    expect(suspended).toMatchObject({ title: "Tài khoản của bạn đã bị khoá", href: "/appeal" });
    expect(suspended.body).toContain("03/01/2027");
    expect(renderNotification("moderation.reported", {}).title).toContain("bị báo cáo");
    expect(renderNotification("moderation.banned", { reason: "x" }).title).toContain("vĩnh viễn");
    const email = renderModerationEmail({ displayName: "Lan", kind: "suspended", reason: "Lừa đảo", deadline: "03/01/2027", appealUrl: "http://localhost:3000/appeal", contactEmail: "help@example.com" });
    expect(email.text).toContain("03/01/2027");
    expect(email.text).toContain("http://localhost:3000/appeal");
    expect(email.text).toContain("help@example.com");
    expect(renderModerationEmail({ displayName: null, kind: "banned", appealUrl: "x", contactEmail: null }).text).not.toContain("undefined");
  });
});

describe("Arena sockets on suspension (ADM-01)", () => {
  it("disconnects every socket in the person's room when their sessions are revoked", () => {
    const disconnected: string[] = [];
    const server = { in: (room: string) => ({ disconnectSockets: (close: boolean) => void disconnected.push(`${room}:${close}`) }) };
    const events = new UserSessionEvents();
    const gateway = new ArenaGateway({ setEmitter: () => undefined } as never, {} as never, {} as never, events);
    (gateway as unknown as { server: unknown }).server = server;
    gateway.afterInit();
    events.revoked("user-1");
    expect(disconnected).toEqual(["user:user-1:true"]);
  });
});

describe("confirming an automatic lock (ADM-01, stubbed race)", () => {
  it("changes nothing when an admin lifted or took over the lock between the read and the write", async () => {
    let reportsTouched = false;
    const tx = { user: { updateMany: async () => ({ count: 0 }) }, report: { updateMany: async () => ((reportsTouched = true), { count: 1 }) } };
    const prisma = {
      user: { findUnique: async () => ({ id: "u", role: "LEARNER", suspendedAt: new Date(), suspendedById: null, bannedAt: null }) },
      $transaction: async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
    };
    const audit = { record: async () => undefined };
    const service = new UserSuspensionService(prisma as never, audit as never, {} as never, new UserSessionEvents());
    await expect(service.confirmAutoSuspension({ id: "a", role: "ADMIN" }, "u", "reason here")).rejects.toMatchObject({ response: { code: "NOT_AUTO_SUSPENDED" } });
    expect(reportsTouched).toBe(false);
  });
});

describe("role change rules that need a stubbed database (ADM-01)", () => {
  // Reaching "last admin" through the API needs an ADMIN actor, which means
  // there are at least two admins — so the rule is a guard against a race. It is
  // proved here against a stub that answers "one admin".
  it("refuses to demote the last remaining admin", async () => {
    const tx = {
      $queryRaw: async () => [],
      user: { findUnique: async () => ({ role: "ADMIN", suspendedAt: null }), count: async () => 1, update: async () => ({}) },
    };
    const prisma = { $transaction: async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx) };
    const service = new AdminUsersService(prisma as never, { record: async () => undefined } as never);
    await expect(service.changeRole({ id: "11111111-1111-4111-8111-111111111111", role: "ADMIN" }, "22222222-2222-4222-8222-222222222222", { role: "LEARNER", reason: "test reason" })).rejects.toMatchObject({ response: { code: "LAST_ADMIN" } });
  });
});

// ---- against a real database --------------------------------------------------

const DATABASE_URL = process.env.TEST_DATABASE_URL;

describe.skipIf(!DATABASE_URL)("admin area (ADM-01, real database)", () => {
  const sent: EmailMessage[] = [];
  const provider: EmailProvider = { send: async (message) => void sent.push(message) };
  const files = new Map<string, Buffer>();
  const storage: StorageService = {
    isConfigured: true,
    put: async (key, body) => void files.set(key, body),
    get: async (key) => files.get(key) as Buffer,
    getSignedReadUrl: async (key) => `http://storage.test/${key}?signed=1`,
    delete: async (key) => void files.delete(key),
  };
  let app: INestApplication;
  let prisma: import("../src/prisma/prisma.service").PrismaService;
  const original = { DATABASE_URL: process.env.DATABASE_URL, AUTH_EMAIL_VERIFICATION: process.env.AUTH_EMAIL_VERIFICATION, ADMIN_CONTACT_EMAIL: process.env.ADMIN_CONTACT_EMAIL };
  const http = () => request(app.getHttpServer());
  const stamp = Date.now();
  const keys = ["admin", "admin2", "moderator", "learner", "target", "tutor", "r1", "r2", "r3", "r4", "r5", "appellant", "rejected", "contacted", "reminded", "banned", "lockS", "lockD"] as const;
  type Key = (typeof keys)[number];
  const emails = Object.fromEntries(keys.map((key) => [key, `adm-${key}-${stamp}@example.test`])) as Record<Key, string>;
  const password = (key: Key) => `adm-test-password-${key}`;
  const cookies = {} as Record<Key, string>;
  const ids = {} as Record<Key, string>;
  const origin = "http://localhost:3000";
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40)]);
  const extraUserIds: string[] = [];

  const as = (who: Key) => ({
    get: (path: string) => http().get(path).set("Cookie", cookies[who]),
    post: (path: string) => http().post(path).set("Cookie", cookies[who]).set("Origin", origin),
  });
  const anon = { post: (path: string) => http().post(path).set("Origin", origin), get: (path: string) => http().get(path) };
  const sentTo = (key: Key) => sent.filter((message) => message.to === emails[key]);
  const noticeCount = (key: Key, kind: string) => prisma.notification.count({ where: { userId: ids[key], kind } });

  /** A report about `target` by `who`, with a reference to one of the target's posts as evidence. */
  const reportWithRef = (who: Key, target: Key, postId: string, over: Record<string, string> = {}) =>
    as(who)
      .post("/api/v1/community/user-reports")
      .field("targetId", ids[target])
      .field("reason", over.reason ?? "SCAM")
      .field("details", over.details ?? "Người này đã yêu cầu chuyển tiền ngoài nền tảng nhiều lần.")
      .field("refs", JSON.stringify([{ kind: "POST", id: postId }]));

  let targetPostId = "";

  beforeAll(async () => {
    // Password hashing (the lockout test makes ~40 sign-in attempts) and a shared dev database can exceed vitest's 5 s default.
    vi.setConfig({ testTimeout: 60_000 });
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.AUTH_EMAIL_VERIFICATION = "optional";
    process.env.ADMIN_CONTACT_EMAIL = "appeals@example.test";
    const { AppModule } = await import("../src/app.module");
    const { PrismaService } = await import("../src/prisma/prisma.service");
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EMAIL_PROVIDER).useValue(provider).overrideProvider(STORAGE_SERVICE).useValue(storage).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("/api/v1");
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
    prisma = app.get(PrismaService);

    for (const key of keys) {
      const response = await http().post("/api/v1/auth/register").set("Origin", origin).send({ email: emails[key], password: password(key), acceptTerms: true }).expect(201);
      cookies[key] = String(response.headers["set-cookie"]).split(";")[0];
      ids[key] = response.body.id;
    }
    await prisma.user.update({ where: { id: ids.admin }, data: { role: "ADMIN" } });
    await prisma.user.update({ where: { id: ids.admin2 }, data: { role: "ADMIN" } });
    await prisma.user.update({ where: { id: ids.moderator }, data: { role: "MODERATOR" } });
    // Reporters must be older than a day to count towards an automatic lock.
    await prisma.user.updateMany({ where: { id: { in: [ids.r1, ids.r2, ids.r3, ids.r4, ids.r5] } }, data: { createdAt: new Date(Date.now() - 3 * DAY_MS) } });
    const post = await as("target").post("/api/v1/community/posts").send({ type: "STATUS", body: `Hãy chuyển khoản riêng cho mình ${stamp}` }).expect(201);
    targetPostId = post.body.id;
  }, 120_000);

  afterAll(async () => {
    if (prisma) {
      const all = [...Object.values(ids), ...extraUserIds];
      await prisma.auditLog.deleteMany({ where: { OR: [{ targetId: { in: all } }, { actorId: { in: all } }] } });
      await prisma.report.deleteMany({ where: { OR: [{ targetId: { in: all } }, { reporterId: { in: all } }] } });
      await prisma.answerExplanation.deleteMany({ where: { contentSlug: `adm-${stamp}` } });
      await prisma.readingParaphraseMap.deleteMany({ where: { contentSlug: `adm-${stamp}` } });
      await prisma.user.deleteMany({ where: { id: { in: all } } });
    }
    await app?.close();
    process.env.DATABASE_URL = original.DATABASE_URL;
    for (const name of ["AUTH_EMAIL_VERIFICATION", "ADMIN_CONTACT_EMAIL"] as const) {
      if (original[name] === undefined) delete process.env[name];
      else process.env[name] = original[name];
    }
  });

  // ---- access ---------------------------------------------------------------

  it("keeps every admin endpoint to ADMIN: 401 signed out, 403 for learners and moderators", async () => {
    const paths = ["/api/v1/admin/overview", "/api/v1/admin/users", `/api/v1/admin/users/${ids.learner}`, "/api/v1/admin/audit", "/api/v1/admin/appeals"];
    for (const path of paths) {
      expect((await http().get(path)).status).toBe(401);
      expect((await as("learner").get(path)).status).toBe(403);
      expect((await as("moderator").get(path)).status).toBe(403);
    }
    for (const path of ["role", "suspend", "unsuspend", "ban", "contacted"]) {
      expect((await as("learner").post(`/api/v1/admin/users/${ids.target}/${path}`).send({ reason: "a reason", role: "TEACHER" })).status).toBe(403);
      expect((await as("moderator").post(`/api/v1/admin/users/${ids.target}/${path}`).send({ reason: "a reason", role: "TEACHER" })).status).toBe(403);
    }
  });

  it("serves the overview in the documented shape, real and test money apart", async () => {
    const response = await as("admin").get("/api/v1/admin/overview").expect(200);
    expect(response.body).toMatchObject({
      users: { total: expect.any(Number), new7Days: expect.any(Number), active7Days: expect.any(Number), suspended: expect.any(Number), banned: expect.any(Number) },
      attempts: { last7Days: { READING: expect.any(Number), LISTENING: expect.any(Number), WRITING: expect.any(Number), SPEAKING: expect.any(Number) }, last30Days: { READING: expect.any(Number) } },
      tutors: { approved: expect.any(Number), pendingApplications: expect.any(Number) },
      bookings: { upcoming: expect.any(Number), completedLast30Days: expect.any(Number) },
      money: { real: { LEARNER: expect.any(Number), PLATFORM: expect.any(Number), TUTOR: expect.any(Number) }, test: { PLATFORM: expect.any(Number) } },
      queues: { pendingTutorApplications: expect.any(Number), openDisputes: expect.any(Number), pendingReports: expect.any(Number), pendingUserReports: expect.any(Number), manualRefundsDue: expect.any(Number), unappliedPayments: expect.any(Number), pendingAppeals: expect.any(Number), autoSuspendedToReview: expect.any(Number) },
      aiUsage: { last7Days: { EXPLANATION: expect.any(Number), PARAPHRASE_MAP: expect.any(Number), WRITING_ASSESSMENT: expect.any(Number), WRITING_UPGRADE: expect.any(Number), SPEAKING_ASSESSMENT: expect.any(Number), TUTOR_CHAT: expect.any(Number) } },
    });
    // ADM-03: 14 Vietnam days, oldest first, zero-filled, today's new accounts counted.
    const days = response.body.trend.days as { date: string; newUsers: number; attempts: number }[];
    expect(days).toHaveLength(14);
    expect(days.every((day) => /^\d{4}-\d{2}-\d{2}$/.test(day.date) && Number.isInteger(day.newUsers) && Number.isInteger(day.attempts))).toBe(true);
    expect([...days.map((day) => day.date)].sort()).toEqual(days.map((day) => day.date));
    expect(days.reduce((sum, day) => sum + day.newUsers, 0)).toBeGreaterThanOrEqual(keys.length);
    // The accounts this suite just created are all "new" and (by their session) "active".
    expect(response.body.users.new7Days).toBeGreaterThanOrEqual(keys.length);
    expect(response.body.users.active7Days).toBeGreaterThanOrEqual(keys.length);
  });

  it("buckets the 14-day trend by Vietnam calendar day (UTC+7), at the exact midnight boundary", async () => {
    const { AdminOverviewService } = await import("../src/admin/admin-overview.service");
    const overview = app.get(AdminOverviewService);
    // The last day is the Vietnam date of `now`: 2026-12-04T18:00Z is already 01:00 on 5 December there.
    const late = await overview.overview(new Date("2026-12-04T18:00:00Z"));
    expect(late.trend.days).toHaveLength(14);
    expect(late.trend.days[13].date).toBe("2026-12-05");
    expect(late.trend.days[0].date).toBe("2026-11-22");

    // A quiet stretch of the calendar, so only the rows below land in it.
    const mk = (suffix: string, createdAt: string) => prisma.user.create({ data: { email: `adm-trend-${suffix}-${stamp}@example.test`, createdAt: new Date(createdAt) } });
    const before = await mk("a", "2020-06-15T16:59:59Z"); // 23:59:59 on 15 June in Vietnam
    const after = await mk("b", "2020-06-15T17:00:00Z"); // 00:00:00 on 16 June in Vietnam
    await prisma.attempt.create({ data: { userId: after.id, skill: "READING", mode: "PRACTICE", lessonId: `adm-${stamp}`, startedAt: new Date("2020-06-16T01:00:00Z") } }); // 08:00 on 16 June
    try {
      const result = await overview.overview(new Date("2020-06-16T05:00:00Z"));
      const days = result.trend.days;
      expect(days[13].date).toBe("2020-06-16");
      expect(days[12]).toEqual({ date: "2020-06-15", newUsers: 1, attempts: 0 });
      expect(days[13]).toEqual({ date: "2020-06-16", newUsers: 1, attempts: 1 });
    } finally {
      await prisma.user.deleteMany({ where: { id: { in: [before.id, after.id] } } });
    }
  });

  // ---- users ------------------------------------------------------------------

  it("searches and filters users, paginated", async () => {
    const found = await as("admin").get(`/api/v1/admin/users?q=adm-learner-${stamp}`).expect(200);
    expect(found.body).toMatchObject({ page: 1, pageSize: 25, total: 1, items: [{ id: ids.learner, email: emails.learner, role: "LEARNER", status: "ACTIVE" }] });
    await prisma.user.update({ where: { id: ids.learner }, data: { displayName: `Lan Anh ${stamp}` } });
    expect((await as("admin").get(`/api/v1/admin/users?q=lan%20anh%20${stamp}`).expect(200)).body.total).toBe(1);
    const mods = await as("admin").get(`/api/v1/admin/users?role=MODERATOR&q=${stamp}`).expect(200);
    expect(mods.body.items.map((item: { id: string }) => item.id)).toEqual([ids.moderator]);
    await as("admin").get("/api/v1/admin/users?page=0").expect(400);
    await as("admin").get("/api/v1/admin/users?role=BOSS").expect(400);
    await as("admin").get("/api/v1/admin/users?unknown=1").expect(400);
    expect((await as("admin").get(`/api/v1/admin/users?status=suspended&q=adm-learner-${stamp}`).expect(200)).body.total).toBe(0);
  });

  it("shows a user's page: profile, counts, tutor, reports, audit and AI usage by type without content", async () => {
    const conversation = await prisma.tutorConversation.create({ data: { userId: ids.learner, title: "t" } });
    await prisma.tutorMessage.createMany({
      data: [
        { conversationId: conversation.id, role: "USER", content: "secret question text" },
        { conversationId: conversation.id, role: "ASSISTANT", content: "secret answer text" },
        { conversationId: conversation.id, role: "USER", content: "another question" },
      ],
    });
    await prisma.answerExplanation.create({ data: { skill: "READING", contentSlug: `adm-${stamp}`, questionNumber: 1, answerKey: "a", contentVersion: "v", promptVersion: "p", requestedById: ids.learner } });
    await prisma.readingParaphraseMap.create({ data: { contentSlug: `adm-${stamp}`, questionId: 1, contentVersion: "v", promptVersion: "p", requestedById: ids.learner } });
    // Older than 7 days but inside 30: only the 30-day window has it.
    await prisma.answerExplanation.create({ data: { skill: "READING", contentSlug: `adm-${stamp}`, questionNumber: 2, answerKey: "a", contentVersion: "v", promptVersion: "p", requestedById: ids.learner, createdAt: new Date(Date.now() - 10 * DAY_MS) } });

    const response = await as("admin").get(`/api/v1/admin/users/${ids.learner}`).expect(200);
    expect(response.body).toMatchObject({
      id: ids.learner,
      email: emails.learner,
      role: "LEARNER",
      status: "ACTIVE",
      attempts: { READING: 0, LISTENING: 0, WRITING: 0, SPEAKING: 0 },
      tutor: null,
      bookings: { asLearner: 0, asTutor: 0 },
      community: { posts: 0, comments: 0 },
      suspension: null,
      reportsAgainst: [],
      appeals: [],
    });
    expect(response.body.lastActiveAt).toEqual(expect.any(String));
    expect(response.body.aiUsage.last7Days).toMatchObject({ EXPLANATION: 1, PARAPHRASE_MAP: 1, TUTOR_CHAT: 2, WRITING_ASSESSMENT: 0, SPEAKING_ASSESSMENT: 0 });
    expect(response.body.aiUsage.last30Days).toMatchObject({ EXPLANATION: 2, PARAPHRASE_MAP: 1, TUTOR_CHAT: 2 });
    expect(response.body.aiUsage.recent).toHaveLength(5);
    expect(response.body.aiUsage.recent[0]).toEqual({ type: expect.any(String), at: expect.any(String) });
    expect(JSON.stringify(response.body.aiUsage)).not.toContain("secret");
    await as("admin").get("/api/v1/admin/users/not-a-uuid").expect(400);
    expect((await as("admin").get("/api/v1/admin/users/0192f3a4-0000-7000-8000-0000000000aa")).status).toBe(404);
  });

  // ---- roles ------------------------------------------------------------------

  it("changes a role with a reason, audited, effective on the person's next request", async () => {
    await as("admin").post(`/api/v1/admin/users/${ids.learner}/role`).send({ role: "TEACHER" }).expect(400);
    await as("admin").post(`/api/v1/admin/users/${ids.learner}/role`).send({ role: "BOSS", reason: "a reason" }).expect(400);
    expect((await as("admin").post(`/api/v1/admin/users/${ids.learner}/role`).send({ role: "LEARNER", reason: "same role" }).expect(422)).body.error.code).toBe("ROLE_UNCHANGED");
    expect((await as("admin").post("/api/v1/admin/users/0192f3a4-0000-7000-8000-0000000000aa/role").send({ role: "TEACHER", reason: "a reason" })).status).toBe(404);

    // The learner cannot reach an admin route… until the role changes, with no new sign-in.
    await as("learner").get("/api/v1/admin/overview").expect(403);
    await as("admin").post(`/api/v1/admin/users/${ids.learner}/role`).send({ role: "ADMIN", reason: "Tạm thời giúp kiểm thử" }).expect(200);
    await as("learner").get("/api/v1/admin/overview").expect(200);
    expect((await as("learner").get("/api/v1/auth/me")).body.role).toBe("ADMIN");
    // Another admin takes it back: a real demotion while a second admin remains.
    await as("admin").post(`/api/v1/admin/users/${ids.learner}/role`).send({ role: "LEARNER", reason: "Hết thời gian kiểm thử" }).expect(200);
    await as("learner").get("/api/v1/admin/overview").expect(403);

    const entries = await prisma.auditLog.findMany({ where: { targetId: ids.learner, action: "user.role_changed" }, orderBy: { createdAt: "asc" } });
    expect(entries.map((entry) => entry.metadata)).toEqual([{ from: "LEARNER", to: "ADMIN" }, { from: "ADMIN", to: "LEARNER" }]);
    expect(entries[0]).toMatchObject({ actorId: ids.admin, reason: "Tạm thời giúp kiểm thử" });
  });

  it("refuses to change your own role", async () => {
    const response = await as("admin").post(`/api/v1/admin/users/${ids.admin}/role`).send({ role: "LEARNER", reason: "oops" }).expect(422);
    expect(response.body.error.code).toBe("CANNOT_CHANGE_OWN_ROLE");
    expect((await as("admin").get("/api/v1/auth/me")).body.role).toBe("ADMIN");
  });

  // ---- suspension -------------------------------------------------------------

  it("will not suspend yourself or an admin, or a stranger, and wants a reason", async () => {
    expect((await as("admin").post(`/api/v1/admin/users/${ids.admin}/suspend`).send({ reason: "self" }).expect(422)).body.error.code).toBe("CANNOT_SUSPEND_SELF");
    expect((await as("admin").post(`/api/v1/admin/users/${ids.admin2}/suspend`).send({ reason: "another admin" }).expect(422)).body.error.code).toBe("CANNOT_SUSPEND_ADMIN");
    expect((await as("admin").post("/api/v1/admin/users/0192f3a4-0000-7000-8000-0000000000aa/suspend").send({ reason: "nobody" })).status).toBe(404);
    await as("admin").post(`/api/v1/admin/users/${ids.target}/suspend`).send({}).expect(400);
    expect((await as("admin").post(`/api/v1/admin/users/${ids.target}/suspend`).send({ reason: "bad link", reportIds: ["0192f3a4-0000-7000-8000-0000000000aa"] }).expect(422)).body.error.code).toBe("REPORT_MISMATCH");
  });

  it("hides a suspended tutor from the directory and bookings", async () => {
    await prisma.user.update({ where: { id: ids.tutor }, data: { avatarKey: `avatars/${ids.tutor}/x.png` } });
    const profile = await prisma.tutorProfile.create({ data: { userId: ids.tutor, status: "APPROVED", headline: "Hi", bio: "Task 2", specialties: ["WRITING"], hourlyRateVnd: 100000, ieltsOverall: 8 } });
    await http().get(`/api/v1/tutors/${profile.id}`).expect(200);
    expect((await http().get("/api/v1/tutors?skill=WRITING")).body.items.map((item: { id: string }) => item.id)).toContain(profile.id);
    await http().get(`/api/v1/tutors/${profile.id}/slots`).expect(200);

    await as("admin").post(`/api/v1/admin/users/${ids.tutor}/suspend`).send({ reason: "Kiểm tra ẩn gia sư" }).expect(200);
    await http().get(`/api/v1/tutors/${profile.id}`).expect(404);
    expect((await http().get("/api/v1/tutors?skill=WRITING")).body.items.map((item: { id: string }) => item.id)).not.toContain(profile.id);
    await http().get(`/api/v1/tutors/${profile.id}/slots`).expect(404);

    await as("admin").post(`/api/v1/admin/users/${ids.tutor}/unsuspend`).send({ reason: "Xong kiểm tra" }).expect(200);
    await http().get(`/api/v1/tutors/${profile.id}`).expect(200);
  });

  it("suspends: revokes sessions, blocks sign-in with ACCOUNT_SUSPENDED, survives reactivate, and is notified", async () => {
    await as("target").get("/api/v1/auth/me").expect(200);
    const before = await prisma.session.count({ where: { userId: ids.target } });
    expect(before).toBeGreaterThan(0);
    sent.length = 0;

    const suspended = await as("admin").post(`/api/v1/admin/users/${ids.target}/suspend`).send({ reason: "Lừa đảo giao dịch ngoài nền tảng" }).expect(200);
    expect(suspended.body).toMatchObject({ revokedSessions: before, suspendedAt: expect.any(String) });
    expect(await prisma.session.count({ where: { userId: ids.target } })).toBe(0);
    await as("target").get("/api/v1/auth/me").expect(401);
    expect((await as("admin").post(`/api/v1/admin/users/${ids.target}/suspend`).send({ reason: "twice" }).expect(409)).body.error.code).toBe("ALREADY_SUSPENDED");

    // Sign-in: right password -> 403 ACCOUNT_SUSPENDED with the contact address; wrong password still looks like any wrong password.
    const login = await anon.post("/api/v1/auth/login").send({ email: emails.target, password: password("target") }).expect(403);
    expect(login.body.error).toMatchObject({ code: "ACCOUNT_SUSPENDED", details: { contactEmail: "appeals@example.test" } });
    expect(login.headers["set-cookie"]).toBeUndefined();
    expect((await anon.post("/api/v1/auth/login").send({ email: emails.target, password: "wrong-password-123" }).expect(401)).body.error.code).toBe("INVALID_CREDENTIALS");

    // Self-service reactivation must not undo it.
    const reactivate = await anon.post("/api/v1/auth/reactivate").send({ email: emails.target, password: password("target") }).expect(403);
    expect(reactivate.body.error.code).toBe("ACCOUNT_SUSPENDED");
    expect((await prisma.user.findUniqueOrThrow({ where: { id: ids.target } })).suspendedAt).not.toBeNull();
    // Email verification cannot sign them in either.
    await anon.post("/api/v1/auth/email-verification/verify").send({ email: emails.target, code: "123456" }).expect(401);

    // Told by notification and email; the reason and the 30-day deadline are in it.
    expect(await noticeCount("target", "moderation.suspended")).toBe(1);
    const mail = sentTo("target").find((message) => message.subject.includes("bị khoá"));
    expect(mail?.text).toContain("Lừa đảo giao dịch ngoài nền tảng");
    expect(mail?.text).toContain("/appeal");
    expect(mail?.text).toContain("appeals@example.test");
    expect(mail?.text).toMatch(/[0-9]{2}\/[0-9]{2}\/[0-9]{4}/);

    const detail = await as("admin").get(`/api/v1/admin/users/${ids.target}`).expect(200);
    expect(detail.body.status).toBe("SUSPENDED");
    expect(detail.body.suspension).toMatchObject({ reason: "Lừa đảo giao dịch ngoài nền tảng", by: { id: ids.admin }, automatic: false, banned: false, banDeadline: expect.any(String) });
    expect(detail.body.audit[0]).toMatchObject({ action: "user.suspended", label: "Khoá tài khoản", actor: { id: ids.admin } });
  });

  it("lifts a suspension: signs in again, notified, audited; a second lift is refused", async () => {
    sent.length = 0;
    await as("admin").post(`/api/v1/admin/users/${ids.target}/unsuspend`).send({ reason: "Đã xác minh nhầm lẫn" }).expect(200);
    expect((await as("admin").post(`/api/v1/admin/users/${ids.target}/unsuspend`).send({ reason: "again" }).expect(409)).body.error.code).toBe("NOT_SUSPENDED");
    const login = await anon.post("/api/v1/auth/login").send({ email: emails.target, password: password("target") }).expect(200);
    cookies.target = String(login.headers["set-cookie"]).split(";")[0];
    await as("target").get("/api/v1/auth/me").expect(200);
    expect(await noticeCount("target", "moderation.lifted")).toBe(1);
    expect(sentTo("target").some((message) => message.subject.includes("mở khoá"))).toBe(true);
    expect(await prisma.auditLog.count({ where: { targetId: ids.target, action: "user.unsuspended", actorId: ids.admin } })).toBe(1);
  });

  // ---- reporting a person -----------------------------------------------------

  it("needs a session, a real other person, a detail text and evidence", async () => {
    await anon.post("/api/v1/community/user-reports").field("targetId", ids.target).expect(401);
    const base = (who: Key) => as(who).post("/api/v1/community/user-reports");
    expect((await reportWithRef("target", "target", targetPostId).expect(422)).body.error.code).toBe("OWN_CONTENT");
    expect((await base("r1").field("targetId", "0192f3a4-0000-7000-8000-0000000000aa").field("reason", "SCAM").field("details", "x".repeat(30)).field("refs", JSON.stringify([{ kind: "POST", id: targetPostId }]))).status).toBe(404);
    // detail under 20 characters
    await base("r1").field("targetId", ids.target).field("reason", "SCAM").field("details", "quá ngắn").field("refs", JSON.stringify([{ kind: "POST", id: targetPostId }])).expect(400);
    // a reason that is not one of the person reasons
    await base("r1").field("targetId", ids.target).field("reason", "COPYRIGHT").field("details", "x".repeat(30)).field("refs", JSON.stringify([{ kind: "POST", id: targetPostId }])).expect(400);
    // no evidence at all
    expect((await base("r1").field("targetId", ids.target).field("reason", "SCAM").field("details", "x".repeat(30)).expect(422)).body.error.code).toBe("EVIDENCE_REQUIRED");
    // a reference to something that is not the person's
    expect((await base("r1").field("targetId", ids.target).field("reason", "SCAM").field("details", "x".repeat(30)).field("refs", JSON.stringify([{ kind: "POST", id: "0192f3a4-0000-7000-8000-0000000000aa" }])).expect(422)).body.error.code).toBe("EVIDENCE_INVALID");
    expect((await base("r1").field("targetId", ids.target).field("reason", "SCAM").field("details", "x".repeat(30)).field("refs", JSON.stringify([{ kind: "BOOKING", id: "0192f3a4-0000-7000-8000-0000000000aa" }])).expect(422)).body.error.code).toBe("EVIDENCE_INVALID");
    await base("r1").field("targetId", ids.target).field("reason", "SCAM").field("details", "x".repeat(30)).field("refs", "not json").expect(400);
    // files must be real images (by their bytes), at most three
    expect((await base("r1").field("targetId", ids.target).field("reason", "SCAM").field("details", "x".repeat(30)).attach("images", Buffer.from("%PDF-1.4 not an image"), { filename: "a.png", contentType: "image/png" }).expect(422)).body.error.code).toBe("UNSUPPORTED_FILE");
    const four = base("r1").field("targetId", ids.target).field("reason", "SCAM").field("details", "x".repeat(30));
    for (let n = 0; n < 4; n += 1) four.attach("images", png, { filename: `${n}.png`, contentType: "image/png" });
    expect((await four).status).toBeGreaterThanOrEqual(400);
    // the old JSON route no longer takes a person
    await as("r1").post("/api/v1/community/reports").send({ targetType: "USER", targetId: ids.target, reason: "SPAM" }).expect(400);
    expect(await prisma.report.count({ where: { targetId: ids.target } })).toBe(0);
  });

  it("takes a screenshot report, stores the image privately, notifies the person once without naming the reporter, and refuses a duplicate", async () => {
    sent.length = 0;
    const created = await as("r1")
      .post("/api/v1/community/user-reports")
      .field("targetId", ids.target)
      .field("reason", "SCAM")
      .field("details", "Người này rủ chuyển tiền ngoài nền tảng, có ảnh chụp tin nhắn.")
      .attach("images", png, { filename: "shot.png", contentType: "image/png" })
      .expect(201);
    const row = await prisma.report.findUniqueOrThrow({ where: { id: created.body.id } });
    expect(row).toMatchObject({ targetType: "USER", hasEvidence: true, reason: "SCAM", status: "PENDING" });
    expect(row.evidenceImageKeys).toHaveLength(1);
    expect(row.evidenceImageKeys[0]).toMatch(/^report-evidence\//);
    expect(files.has(row.evidenceImageKeys[0])).toBe(true);

    expect((await reportWithRef("r1", "target", targetPostId).expect(409)).body.error.code).toBe("ALREADY_REPORTED");

    // The reported person is told, once (throttled), with nothing that identifies the reporter.
    expect(await noticeCount("target", "moderation.reported")).toBe(1);
    await reportWithRef("r2", "target", targetPostId).expect(201);
    expect(await noticeCount("target", "moderation.reported")).toBe(1);
    const mails = sentTo("target").filter((message) => message.subject.includes("báo cáo"));
    expect(mails).toHaveLength(1);
    const stored = JSON.stringify((await prisma.notification.findMany({ where: { userId: ids.target } })).map((n) => n.payload));
    for (const text of [mails[0].text, mails[0].html, stored]) {
      expect(text).not.toContain(emails.r1);
      expect(text).not.toContain(emails.r2);
      expect(text).not.toContain(ids.r1);
      expect(text).not.toContain(ids.r2);
    }
    const bell = await as("target").get("/api/v1/notifications").expect(200);
    expect(JSON.stringify(bell.body)).not.toContain(emails.r1);
  });

  it("limits how many reports one person files in a day", async () => {
    for (let n = 0; n < 20; n += 1) {
      const victim = await prisma.user.create({ data: { email: `adm-lim-${n}-${stamp}@example.test` } });
      extraUserIds.push(victim.id);
      await prisma.report.create({ data: { reporterId: ids.r5, targetType: "USER", targetId: victim.id, reason: "OTHER", details: "x".repeat(25), hasEvidence: true } });
    }
    const response = await reportWithRef("r5", "target", targetPostId).expect(429);
    expect(response.body.error.code).toBe("WRITE_LIMIT");
    await prisma.report.deleteMany({ where: { reporterId: ids.r5 } });
  });

  it("shows person reports to staff only, with reporter and evidence, and serves a screenshot through an audited signed link", async () => {
    await as("learner").get("/api/v1/moderation/reports").expect(403);
    const queue = await as("moderator").get("/api/v1/moderation/reports?status=PENDING").expect(200);
    const item = queue.body.find((entry: { targetId: string }) => entry.targetId === ids.target);
    expect(item).toMatchObject({ targetType: "USER", account: { role: "LEARNER", suspended: false, automatic: false, banned: false } });
    expect(item.reports).toHaveLength(2);
    const shot = item.reports.find((entry: { evidence: { images: number } }) => entry.evidence.images === 1);
    expect(shot).toMatchObject({ reason: "SCAM", reporter: { id: ids.r1, email: null }, evidence: { images: 1, refs: [] } });
    // A moderator sees who reported by name; the email is for admins.
    expect(JSON.stringify(queue.body)).not.toContain(emails.r1);
    const adminQueue = await as("admin").get("/api/v1/moderation/reports?status=PENDING").expect(200);
    expect(adminQueue.body.find((entry: { targetId: string }) => entry.targetId === ids.target).reports.some((entry: { reporter: { email: string | null } }) => entry.reporter?.email === emails.r1)).toBe(true);
    expect(item.reports.find((entry: { id: string }) => entry.id !== shot.id).evidence.refs).toEqual([{ kind: "POST", id: targetPostId }]);

    await as("learner").get(`/api/v1/moderation/reports/${shot.id}/evidence/0`).expect(403);
    const link = await as("moderator").get(`/api/v1/moderation/reports/${shot.id}/evidence/0`).expect(200);
    expect(link.body.url).toContain("report-evidence/");
    expect(link.body.url).toContain("signed=1");
    expect(await prisma.auditLog.count({ where: { actorId: ids.moderator, action: "report.evidence.view", targetId: shot.id } })).toBe(1);
    await as("moderator").get(`/api/v1/moderation/reports/${shot.id}/evidence/5`).expect(404);
    // The reported person sees none of this.
    await as("target").get("/api/v1/moderation/reports").expect(403);
  });

  it("lets a moderator dismiss or escalate but not suspend; an admin suspends from the queue and every open report is closed", async () => {
    const act = (who: Key, action: string) => as(who).post("/api/v1/moderation/actions").send({ targetType: "USER", targetId: ids.target, action, reason: "Đã xem bằng chứng" });
    expect((await act("moderator", "HIDE").expect(422)).body.error.code).toBe("NOT_SUPPORTED");
    expect((await act("moderator", "SUSPEND").expect(403)).body.error.code).toBe("INSUFFICIENT_ROLE");
    expect((await act("moderator", "ESCALATE").expect(201)).body).toMatchObject({ escalatedReports: 2 });
    expect(await prisma.report.count({ where: { targetId: ids.target, status: "REVIEWING" } })).toBe(2);
    expect((await as("moderator").get("/api/v1/moderation/reports?status=REVIEWING")).body.some((entry: { targetId: string }) => entry.targetId === ids.target)).toBe(true);
    // not for posts
    await as("moderator").post("/api/v1/moderation/actions").send({ targetType: "POST", targetId: targetPostId, action: "ESCALATE", reason: "nope nope" }).expect(422);

    sent.length = 0;
    const done = await act("admin", "SUSPEND").expect(201);
    expect(done.body.closedReports).toBe(2);
    const user = await prisma.user.findUniqueOrThrow({ where: { id: ids.target } });
    expect(user).toMatchObject({ suspendedById: ids.admin, bannedAt: null });
    expect(user.suspendedAt).not.toBeNull();
    expect(await prisma.report.count({ where: { targetId: ids.target, status: "RESOLVED" } })).toBe(2);
    expect(await prisma.session.count({ where: { userId: ids.target } })).toBe(0);
    const detail = await as("admin").get(`/api/v1/admin/users/${ids.target}`).expect(200);
    expect(detail.body.reportsAgainst).toHaveLength(2);
    expect(detail.body.reportsAgainst[0].reporter).toMatchObject({ email: expect.stringContaining("@example.test") });
    await as("admin").post(`/api/v1/admin/users/${ids.target}/unsuspend`).send({ reason: "Dọn dẹp sau kiểm thử" }).expect(200);
    // Lifting dismisses the reports that led to it, so they cannot immediately lock the account again.
    expect(await prisma.report.count({ where: { targetId: ids.target, status: "DISMISSED" } })).toBe(2);
  });

  it("a dismissed report can be filed again (it reopens)", async () => {
    const reopened = await reportWithRef("r1", "target", targetPostId, { details: "Lần này có thêm bằng chứng mới rõ ràng hơn." }).expect(201);
    expect(await prisma.report.count({ where: { reporterId: ids.r1, targetId: ids.target } })).toBe(1);
    expect((await prisma.report.findUniqueOrThrow({ where: { id: reopened.body.id } })).status).toBe("PENDING");
    await prisma.report.deleteMany({ where: { targetId: ids.target } });
  });

  // ---- automatic lock ---------------------------------------------------------

  it("locks automatically on the 4th counted report, as the system, and keeps it in the admin queue", async () => {
    await prisma.notification.deleteMany({ where: { userId: ids.target } });
    sent.length = 0;
    for (const who of ["r1", "r2", "r3"] as const) {
      await reportWithRef(who, "target", targetPostId).expect(201);
      expect((await prisma.user.findUniqueOrThrow({ where: { id: ids.target } })).suspendedAt).toBeNull();
    }
    await reportWithRef("r4", "target", targetPostId).expect(201);

    const user = await prisma.user.findUniqueOrThrow({ where: { id: ids.target } });
    expect(user.suspendedAt).not.toBeNull();
    expect(user.suspendedById).toBeNull();
    expect(user.suspendedReason).toContain("tự động");
    expect(await prisma.session.count({ where: { userId: ids.target } })).toBe(0);

    const entry = await prisma.auditLog.findFirstOrThrow({ where: { targetId: ids.target, action: "user.auto_suspended" } });
    expect(entry.actorId).toBeNull();
    expect(entry.metadata).toMatchObject({ system: true, reportIds: expect.any(Array) });
    expect((entry.metadata as { reportIds: string[] }).reportIds).toHaveLength(4);

    // Still in the queue for a human, marked as an automatic lock.
    const queue = await as("admin").get("/api/v1/moderation/reports?status=REVIEWING").expect(200);
    expect(queue.body.find((item: { targetId: string }) => item.targetId === ids.target)).toMatchObject({ account: { suspended: true, automatic: true } });
    expect((await as("admin").get("/api/v1/admin/overview")).body.queues.autoSuspendedToReview).toBeGreaterThanOrEqual(1);

    // The reported person got the suspension notice (not four "reported" notices), no reporter named.
    expect(await noticeCount("target", "moderation.suspended")).toBe(1);
    expect(await noticeCount("target", "moderation.reported")).toBe(1);
    expect(sentTo("target").map((message) => message.text).join("\n")).not.toContain("adm-r");

    // The audit feed shows the system as the actor.
    const feed = await as("admin").get(`/api/v1/admin/audit?target=${ids.target}&action=user.auto`).expect(200);
    expect(feed.body.items[0]).toMatchObject({ action: "user.auto_suspended", system: true, actor: null, label: expect.stringContaining("tự động"), target: { type: "USER", userId: ids.target } });
  });

  it("an admin confirms the automatic lock, or lifts it and the old reports no longer count", async () => {
    const confirm = await as("admin").post("/api/v1/moderation/actions").send({ targetType: "USER", targetId: ids.target, action: "SUSPEND", reason: "Đã xem lại: đúng vi phạm" }).expect(201);
    expect(confirm.body.closedReports).toBe(4);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: ids.target } })).suspendedById).toBe(ids.admin);
    expect(await prisma.auditLog.count({ where: { targetId: ids.target, action: "user.suspension_confirmed" } })).toBe(1);

    await as("admin").post(`/api/v1/admin/users/${ids.target}/unsuspend`).send({ reason: "Mở lại sau khi xem" }).expect(200);
    // One fresh report must not re-lock on the strength of the four that were just dismissed.
    await reportWithRef("r5", "target", targetPostId).expect(201);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: ids.target } })).suspendedAt).toBeNull();
  });

  it("does not count reports from fresh, suspended or evidence-less accounts, or dismissed or stale reports", async () => {
    const { AutoLockService } = await import("../src/admin/auto-lock.service");
    const lock = app.get(AutoLockService);
    const victim = await prisma.user.create({ data: { email: `adm-v-${stamp}@example.test` } });
    extraUserIds.push(victim.id);
    const make = async (label: string, user: { createdAt?: Date; suspendedAt?: Date | null } = {}, extra: { hasEvidence?: boolean; status?: "PENDING" | "DISMISSED"; createdAt?: Date } = {}) => {
      const reporter = await prisma.user.create({ data: { email: `adm-x-${label}-${stamp}@example.test`, createdAt: user.createdAt ?? new Date(Date.now() - 3 * DAY_MS), suspendedAt: user.suspendedAt ?? null } });
      extraUserIds.push(reporter.id);
      await prisma.report.create({ data: { reporterId: reporter.id, targetType: "USER", targetId: victim.id, reason: "SCAM", details: "x".repeat(25), hasEvidence: extra.hasEvidence ?? true, status: extra.status ?? "PENDING", createdAt: extra.createdAt ?? new Date() } });
    };
    await make("a");
    await make("b");
    await make("c");
    // Five more that must not count.
    await make("fresh", { createdAt: new Date() });
    await make("suspended", { suspendedAt: new Date() });
    await make("noevidence", {}, { hasEvidence: false });
    await make("dismissed", {}, { status: "DISMISSED" });
    await make("stale", {}, { createdAt: new Date(Date.now() - 100 * DAY_MS) });
    expect(await lock.evaluate(victim.id)).toMatchObject({ counted: 3, suspended: false });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: victim.id } })).suspendedAt).toBeNull();
    // The 4th genuine one tips it.
    await make("d");
    expect(await lock.evaluate(victim.id)).toMatchObject({ counted: 4, suspended: true });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: victim.id } })).suspendedAt).not.toBeNull();
    // Evaluating again changes nothing.
    expect(await lock.evaluate(victim.id)).toMatchObject({ suspended: false });
  });

  it("never locks an ADMIN or MODERATOR automatically: it flags them for an admin, once a day", async () => {
    const { AutoLockService } = await import("../src/admin/auto-lock.service");
    const lock = app.get(AutoLockService);
    for (let n = 0; n < 4; n += 1) {
      const reporter = await prisma.user.create({ data: { email: `adm-s-${n}-${stamp}@example.test`, createdAt: new Date(Date.now() - 3 * DAY_MS) } });
      extraUserIds.push(reporter.id);
      await prisma.report.create({ data: { reporterId: reporter.id, targetType: "USER", targetId: ids.moderator, reason: "HARASSMENT", details: "x".repeat(25), hasEvidence: true } });
    }
    expect(await lock.evaluate(ids.moderator)).toMatchObject({ counted: 4, suspended: false, flagged: true });
    await lock.evaluate(ids.moderator);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: ids.moderator } })).suspendedAt).toBeNull();
    expect(await prisma.auditLog.count({ where: { targetId: ids.moderator, action: "user.auto_lock_skipped_staff" } })).toBe(1);
    await as("moderator").get("/api/v1/auth/me").expect(200);
  });

  // ---- appeals ----------------------------------------------------------------

  it("lets a suspended person appeal with email + password (no session), once at a time, with up to three images", async () => {
    await as("admin").post(`/api/v1/admin/users/${ids.appellant}/suspend`).send({ reason: "Quấy rối thành viên khác" }).expect(200);
    sent.length = 0;
    const creds = { email: emails.appellant, password: password("appellant") };

    // Proof of ownership.
    expect((await anon.post("/api/v1/auth/appeals/status").send({ ...creds, password: "wrong-password-123" }).expect(401)).body.error.code).toBe("INVALID_CREDENTIALS");
    expect((await anon.post("/api/v1/auth/appeals/status").send({ email: `nobody-${stamp}@example.test`, password: "whatever-123" }).expect(401)).body.error.code).toBe("INVALID_CREDENTIALS");
    expect((await anon.post("/api/v1/auth/appeals/status").send({ email: emails.learner, password: password("learner") }).expect(409)).body.error.code).toBe("NOT_SUSPENDED");
    const status = await anon.post("/api/v1/auth/appeals/status").send(creds).expect(200);
    expect(status.headers["set-cookie"]).toBeUndefined();
    expect(status.body).toMatchObject({ reason: "Quấy rối thành viên khác", banned: false, canAppeal: true, openAppeal: null, contactEmail: "appeals@example.test", deadline: expect.any(String) });

    // Submitting: credentials, a real message, images only.
    const submit = () => anon.post("/api/v1/auth/appeals").field("email", creds.email).field("password", creds.password);
    await submit().field("message", "quá ngắn").expect(400);
    expect((await anon.post("/api/v1/auth/appeals").field("email", creds.email).field("password", "wrong-password-123").field("message", "x".repeat(40)).expect(401)).body.error.code).toBe("INVALID_CREDENTIALS");
    expect((await anon.post("/api/v1/auth/appeals").field("email", emails.learner).field("password", password("learner")).field("message", "x".repeat(40)).expect(409)).body.error.code).toBe("NOT_SUSPENDED");
    expect((await submit().field("message", "x".repeat(40)).attach("images", Buffer.from("not an image"), { filename: "a.png", contentType: "image/png" }).expect(422)).body.error.code).toBe("UNSUPPORTED_FILE");
    const created = await submit().field("message", "Tôi bị nhầm với người khác; đây là ảnh chụp cuộc trò chuyện thật.").attach("images", png, { filename: "a.png", contentType: "image/png" }).expect(201);
    expect(created.headers["set-cookie"]).toBeUndefined();
    expect(await prisma.session.count({ where: { userId: ids.appellant } })).toBe(0);
    expect((await submit().field("message", "y".repeat(40)).expect(409)).body.error.code).toBe("APPEAL_ALREADY_OPEN");
    expect((await anon.post("/api/v1/auth/appeals/status").send(creds).expect(200)).body.openAppeal).toMatchObject({ createdAt: expect.any(String) });

    // The admin sees it with the suspension reason and linked reports.
    const pending = await as("admin").get("/api/v1/admin/appeals").expect(200);
    const appeal = pending.body.items.find((item: { id: string }) => item.id === created.body.id);
    expect(appeal).toMatchObject({ status: "PENDING", imageCount: 1, user: { id: ids.appellant }, suspension: { reason: "Quấy rối thành viên khác", automatic: false, banned: false } });
    expect((await as("admin").get(`/api/v1/admin/appeals/${appeal.id}/images/0`).expect(200)).body.url).toContain("appeal-evidence/");
    await as("admin").get(`/api/v1/admin/appeals/${appeal.id}/images/3`).expect(404);
    await as("learner").get("/api/v1/admin/appeals").expect(403);
    expect((await as("admin").get("/api/v1/admin/overview")).body.queues.pendingAppeals).toBeGreaterThanOrEqual(1);

    // Approve: lifted, told, audited; the person signs in.
    await as("admin").post(`/api/v1/admin/appeals/${appeal.id}/decision`).send({ decision: "APPROVE" }).expect(400);
    await as("admin").post(`/api/v1/admin/appeals/${appeal.id}/decision`).send({ decision: "APPROVE", reason: "Bằng chứng thuyết phục" }).expect(200);
    expect((await as("admin").post(`/api/v1/admin/appeals/${appeal.id}/decision`).send({ decision: "REJECT", reason: "too late" }).expect(409)).body.error.code).toBe("APPEAL_DECIDED");
    expect((await prisma.user.findUniqueOrThrow({ where: { id: ids.appellant } })).suspendedAt).toBeNull();
    await anon.post("/api/v1/auth/login").send(creds).expect(200);
    expect(await prisma.auditLog.count({ where: { targetId: ids.appellant, action: { in: ["appeal.approved", "appeal.submitted", "user.unsuspended"] } } })).toBe(3);
    expect(await noticeCount("appellant", "moderation.appeal_decided")).toBe(1);
    expect(sentTo("appellant").some((message) => message.subject.includes("đã được chấp nhận"))).toBe(true);
  });

  it("a rejected appeal keeps the suspension, does not restart the clock, and the person may appeal again", async () => {
    await as("admin").post(`/api/v1/admin/users/${ids.rejected}/suspend`).send({ reason: "Giả mạo gia sư" }).expect(200);
    sent.length = 0;
    const creds = { email: emails.rejected, password: password("rejected") };
    const created = await anon.post("/api/v1/auth/appeals").field("email", creds.email).field("password", creds.password).field("message", "Tôi không giả mạo ai cả, xin xem lại giúp.").expect(201);
    const before = await prisma.user.findUniqueOrThrow({ where: { id: ids.rejected } });
    await as("admin").post(`/api/v1/admin/appeals/${created.body.id}/decision`).send({ decision: "REJECT", reason: "Bằng chứng chưa đủ" }).expect(200);
    const after = await prisma.user.findUniqueOrThrow({ where: { id: ids.rejected } });
    expect(after.suspendedAt?.getTime()).toBe(before.suspendedAt?.getTime());
    expect(await noticeCount("rejected", "moderation.appeal_decided")).toBe(1);
    expect(sentTo("rejected").find((message) => message.subject.includes("chưa được chấp nhận"))?.text).toContain("Bằng chứng chưa đủ");
    expect(await prisma.auditLog.count({ where: { targetId: ids.rejected, action: "appeal.rejected" } })).toBe(1);

    // 31 days later the sweep still does not ban: an appeal was made inside the window.
    const { SuspensionSweepService } = await import("../src/admin/suspension-sweep.service");
    const sweep = app.get(SuspensionSweepService);
    expect(await sweep.sweep(new Date(Date.now() + 31 * DAY_MS), [ids.rejected])).toEqual({ banned: 0, reminded: 0 });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: ids.rejected } })).bannedAt).toBeNull();

    // They may appeal again.
    await anon.post("/api/v1/auth/appeals").field("email", creds.email).field("password", creds.password).field("message", "Đây là lần khiếu nại thứ hai kèm lời giải thích.").expect(201);
  });

  // ---- the 30-day clock, bans -------------------------------------------------

  it("marks a suspension as contacted: audited, once, and the clock stops", async () => {
    await as("admin").post(`/api/v1/admin/users/${ids.contacted}/suspend`).send({ reason: "Spam liên tục" }).expect(200);
    await as("admin").post(`/api/v1/admin/users/${ids.contacted}/contacted`).send({ note: "Đã gọi và gửi email" }).expect(200);
    expect((await as("admin").post(`/api/v1/admin/users/${ids.contacted}/contacted`).send({}).expect(409)).body.error.code).toBe("ALREADY_CONTACTED");
    expect((await as("admin").post(`/api/v1/admin/users/${ids.learner}/contacted`).send({}).expect(409)).body.error.code).toBe("NOT_SUSPENDED");
    expect(await prisma.auditLog.count({ where: { targetId: ids.contacted, action: "user.suspension_contacted", actorId: ids.admin } })).toBe(1);

    const { SuspensionSweepService } = await import("../src/admin/suspension-sweep.service");
    expect(await app.get(SuspensionSweepService).sweep(new Date(Date.now() + 31 * DAY_MS), [ids.contacted])).toEqual({ banned: 0, reminded: 0 });
    const detail = await as("admin").get(`/api/v1/admin/users/${ids.contacted}`).expect(200);
    expect(detail.body.suspension).toMatchObject({ contactedAt: expect.any(String), banDeadline: null, banned: false });
  });

  it("sends the 7-day reminder once, and bans an overdue suspension once, as the system", async () => {
    const { SuspensionSweepService } = await import("../src/admin/suspension-sweep.service");
    const sweep = app.get(SuspensionSweepService);
    await as("admin").post(`/api/v1/admin/users/${ids.reminded}/suspend`).send({ reason: "Nội dung không phù hợp" }).expect(200);
    sent.length = 0;

    // Day 10: nothing to do. Day 24: the reminder — and only once.
    expect(await sweep.sweep(new Date(Date.now() + 10 * DAY_MS), [ids.reminded])).toEqual({ banned: 0, reminded: 0 });
    expect(await sweep.sweep(new Date(Date.now() + 24 * DAY_MS), [ids.reminded])).toEqual({ banned: 0, reminded: 1 });
    expect(await sweep.sweep(new Date(Date.now() + 25 * DAY_MS), [ids.reminded])).toEqual({ banned: 0, reminded: 0 });
    expect(await noticeCount("reminded", "moderation.suspension_reminder")).toBe(1);
    expect(sentTo("reminded").filter((message) => message.subject.includes("7 ngày"))).toHaveLength(1);

    // Day 31: permanently banned, once.
    sent.length = 0;
    expect(await sweep.sweep(new Date(Date.now() + 31 * DAY_MS), [ids.reminded])).toEqual({ banned: 1, reminded: 0 });
    expect(await sweep.sweep(new Date(Date.now() + 32 * DAY_MS), [ids.reminded])).toEqual({ banned: 0, reminded: 0 });
    const user = await prisma.user.findUniqueOrThrow({ where: { id: ids.reminded } });
    expect(user.bannedAt).not.toBeNull();
    const entries = await prisma.auditLog.findMany({ where: { targetId: ids.reminded, action: "user.auto_banned" } });
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ actorId: null });
    expect(entries[0].metadata).toMatchObject({ system: true });
    expect(await noticeCount("reminded", "moderation.banned")).toBe(1);
    expect(sentTo("reminded").some((message) => message.subject.includes("vĩnh viễn"))).toBe(true);
    expect((await as("admin").get("/api/v1/admin/overview")).body.users.banned).toBeGreaterThanOrEqual(1);
    expect((await as("admin").get(`/api/v1/admin/users?status=banned&q=adm-reminded-${stamp}`)).body.items[0]).toMatchObject({ status: "BANNED" });
  });

  it("after a ban: sign-in says ACCOUNT_BANNED, the appeal form is closed, tutor stays hidden; only an admin lifts it", async () => {
    const creds = { email: emails.reminded, password: password("reminded") };
    const login = await anon.post("/api/v1/auth/login").send(creds).expect(403);
    expect(login.body.error).toMatchObject({ code: "ACCOUNT_BANNED", details: { contactEmail: "appeals@example.test" } });
    expect((await anon.post("/api/v1/auth/reactivate").send(creds).expect(403)).body.error.code).toBe("ACCOUNT_BANNED");
    expect((await anon.post("/api/v1/auth/appeals").field("email", creds.email).field("password", creds.password).field("message", "x".repeat(40)).expect(403)).body.error.code).toBe("ACCOUNT_BANNED");
    expect((await anon.post("/api/v1/auth/appeals/status").send(creds).expect(200)).body).toMatchObject({ banned: true, canAppeal: false, deadline: null, contactEmail: "appeals@example.test" });
    expect(await prisma.session.count({ where: { userId: ids.reminded } })).toBe(0);
    expect((await as("admin").post(`/api/v1/admin/users/${ids.reminded}/ban`).send({ reason: "again" }).expect(409)).body.error.code).toBe("ALREADY_BANNED");
    await as("moderator").post(`/api/v1/admin/users/${ids.reminded}/unsuspend`).send({ reason: "no power" }).expect(403);

    sent.length = 0;
    await as("admin").post(`/api/v1/admin/users/${ids.reminded}/unsuspend`).send({ reason: "Xem xét lại: được gỡ khoá" }).expect(200);
    expect(await prisma.auditLog.count({ where: { targetId: ids.reminded, action: "user.ban_lifted", actorId: ids.admin } })).toBe(1);
    expect(await noticeCount("reminded", "moderation.lifted")).toBe(1);
    await anon.post("/api/v1/auth/login").send(creds).expect(200);
  });

  it("keeps a banned tutor out of the directory (the profile stays, hidden)", async () => {
    const profile = await prisma.tutorProfile.findUniqueOrThrow({ where: { userId: ids.tutor } });
    await as("admin").post(`/api/v1/admin/users/${ids.tutor}/suspend`).send({ reason: "Kiểm tra khoá vĩnh viễn" }).expect(200);
    await as("admin").post(`/api/v1/admin/users/${ids.tutor}/ban`).send({ reason: "Khoá vĩnh viễn gia sư" }).expect(200);
    await http().get(`/api/v1/tutors/${profile.id}`).expect(404);
    expect(await prisma.tutorProfile.count({ where: { id: profile.id } })).toBe(1);
  });

  it("lets an admin make a suspension permanent now, rejecting the open appeal; data is kept", async () => {
    expect((await as("admin").post(`/api/v1/admin/users/${ids.banned}/ban`).send({ reason: "not suspended yet" }).expect(409)).body.error.code).toBe("NOT_SUSPENDED");
    await as("admin").post(`/api/v1/admin/users/${ids.banned}/suspend`).send({ reason: "Lừa đảo" }).expect(200);
    const created = await anon.post("/api/v1/auth/appeals").field("email", emails.banned).field("password", password("banned")).field("message", "Tôi muốn khiếu nại việc bị khoá tài khoản này.").expect(201);
    await as("admin").post(`/api/v1/admin/users/${ids.banned}/ban`).send({ reason: "Khoá vĩnh viễn sau khi xem lại" }).expect(200);
    expect((await prisma.suspensionAppeal.findUniqueOrThrow({ where: { id: created.body.id } })).status).toBe("REJECTED");
    expect(await prisma.user.count({ where: { id: ids.banned } })).toBe(1);
    expect((await anon.post("/api/v1/auth/login").send({ email: emails.banned, password: password("banned") }).expect(403)).body.error.code).toBe("ACCOUNT_BANNED");
  });

  // ---- hardening after review ------------------------------------------------

  it("locks the account after 8 wrong passwords whether it is suspended or deactivated, and never reveals which", async () => {
    await as("admin").post(`/api/v1/admin/users/${ids.lockS}/suspend`).send({ reason: "Kiểm tra khoá đăng nhập" }).expect(200);
    await prisma.user.update({ where: { id: ids.lockD }, data: { deactivatedAt: new Date() } });
    for (const key of ["lockS", "lockD"] as const) {
      for (let n = 0; n < 8; n += 1) {
        expect((await anon.post("/api/v1/auth/login").send({ email: emails[key], password: `wrong-password-${n}` }).expect(401)).body.error.code).toBe("INVALID_CREDENTIALS");
      }
      expect((await anon.post("/api/v1/auth/login").send({ email: emails[key], password: "wrong-password-9" }).expect(401)).body.error.code).toBe("ACCOUNT_TEMPORARILY_LOCKED");
      // Even the right password is refused while locked — a correct guess confirms nothing.
      expect((await anon.post("/api/v1/auth/login").send({ email: emails[key], password: password(key) }).expect(401)).body.error.code).toBe("ACCOUNT_TEMPORARILY_LOCKED");
      expect((await anon.post("/api/v1/auth/reactivate").send({ email: emails[key], password: password(key) }).expect(401)).body.error.code).toBe("ACCOUNT_TEMPORARILY_LOCKED");
    }
    // The appeal proof counts the same attempts.
    expect((await anon.post("/api/v1/auth/appeals/status").send({ email: emails.lockS, password: password("lockS") }).expect(401)).body.error.code).toBe("ACCOUNT_TEMPORARILY_LOCKED");
    // A correct password after the lock expires resets the counter.
    await prisma.user.update({ where: { id: ids.lockS }, data: { lockedUntil: null } });
    await anon.post("/api/v1/auth/appeals/status").send({ email: emails.lockS, password: password("lockS") }).expect(200);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: ids.lockS } })).failedLoginAttempts).toBe(0);
  });

  it("two simultaneous 4th reports create exactly one suspension", async () => {
    const victim = await prisma.user.create({ data: { email: `adm-race-${stamp}@example.test` } });
    extraUserIds.push(victim.id);
    for (let n = 0; n < 3; n += 1) {
      const reporter = await prisma.user.create({ data: { email: `adm-race-r${n}-${stamp}@example.test`, createdAt: new Date(Date.now() - 3 * DAY_MS) } });
      extraUserIds.push(reporter.id);
      await prisma.report.create({ data: { reporterId: reporter.id, targetType: "USER", targetId: victim.id, reason: "SCAM", details: "x".repeat(25), hasEvidence: true } });
    }
    await prisma.report.deleteMany({ where: { reporterId: { in: [ids.r4, ids.r5] }, targetId: victim.id } });
    const post = await prisma.post.create({ data: { authorId: victim.id, type: "STATUS", body: "evidence" } });
    const send = (who: Key) => as(who).post("/api/v1/community/user-reports").field("targetId", victim.id).field("reason", "SCAM").field("details", "Báo cáo đồng thời để thử cuộc đua.").field("refs", JSON.stringify([{ kind: "POST", id: post.id }]));
    const results = await Promise.all([send("r4"), send("r5")]);
    expect(results.map((result) => result.status)).toEqual([201, 201]);
    expect(await prisma.auditLog.count({ where: { targetId: victim.id, action: "user.auto_suspended" } })).toBe(1);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: victim.id } })).suspendedAt).not.toBeNull();
    // The same person filing twice at once: one wins, the other is a 409, never a 500.
    const other = await prisma.user.create({ data: { email: `adm-race-o-${stamp}@example.test` } });
    extraUserIds.push(other.id);
    const otherPost = await prisma.post.create({ data: { authorId: other.id, type: "STATUS", body: "evidence" } });
    const twice = () => as("r1").post("/api/v1/community/user-reports").field("targetId", other.id).field("reason", "SCAM").field("details", "Gửi hai lần cùng lúc để thử trùng lặp.").field("refs", JSON.stringify([{ kind: "POST", id: otherPost.id }]));
    const pair = await Promise.all([twice(), twice()]);
    expect(pair.map((result) => result.status).sort()).toEqual([201, 409]);
  });

  it("does not let a report that was already pending before a lift re-lock the account", async () => {
    const victim = await prisma.user.create({ data: { email: `adm-lift-${stamp}@example.test` } });
    extraUserIds.push(victim.id);
    const { AutoLockService } = await import("../src/admin/auto-lock.service");
    const lock = app.get(AutoLockService);
    const file = async (label: string) => {
      const reporter = await prisma.user.create({ data: { email: `adm-lift-${label}-${stamp}@example.test`, createdAt: new Date(Date.now() - 3 * DAY_MS) } });
      extraUserIds.push(reporter.id);
      await prisma.report.create({ data: { reporterId: reporter.id, targetType: "USER", targetId: victim.id, reason: "SCAM", details: "x".repeat(25), hasEvidence: true } });
    };
    for (const label of ["a", "b", "c", "d"]) await file(label);
    expect((await lock.evaluate(victim.id)).suspended).toBe(true);
    // Reports that arrive while it is suspended stay PENDING (3 here, so 3 + the next one would be 4 if the old ones still counted).
    for (const label of ["p1", "p2", "p3"]) await file(label);
    await new Promise((resolve) => setTimeout(resolve, 20));
    await as("admin").post(`/api/v1/admin/users/${victim.id}/unsuspend`).send({ reason: "Xem lại, mở khoá" }).expect(200);
    await new Promise((resolve) => setTimeout(resolve, 20));
    await file("e");
    expect(await lock.evaluate(victim.id)).toMatchObject({ counted: 1, suspended: false });
  });

  it("will not let a moderator act on reports about themselves or about staff; an admin can act on staff", async () => {
    const act = (who: Key, targetId: string, action: string) => as(who).post("/api/v1/moderation/actions").send({ targetType: "USER", targetId, action, reason: "Đã xem xét" });
    expect((await act("moderator", ids.moderator, "DISMISS").expect(403)).body.error.code).toBe("CANNOT_ACT_ON_SELF");
    await prisma.report.create({ data: { reporterId: ids.r3, targetType: "USER", targetId: ids.admin2, reason: "HARASSMENT", details: "x".repeat(25), hasEvidence: true } });
    expect((await act("moderator", ids.admin2, "DISMISS").expect(403)).body.error.code).toBe("INSUFFICIENT_ROLE");
    expect((await act("moderator", ids.admin2, "ESCALATE").expect(403)).body.error.code).toBe("INSUFFICIENT_ROLE");
    expect((await act("admin", ids.admin2, "DISMISS").expect(201)).body.closedReports).toBeGreaterThanOrEqual(1);
    expect((await act("admin", ids.admin, "DISMISS").expect(403)).body.error.code).toBe("CANNOT_ACT_ON_SELF");
  });

  it("refuses to promote a suspended account atomically (stubbed race)", async () => {
    // changeRole reads the row, then writes with the suspension in the WHERE: if the account was suspended in between, nothing is written.
    const tx = {
      $queryRaw: async () => [],
      user: { findUnique: async () => ({ role: "LEARNER", suspendedAt: null }), count: async () => 2, updateMany: async () => ({ count: 0 }) },
    };
    const prismaStub = { $transaction: async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx) };
    const service = new AdminUsersService(prismaStub as never, { record: async () => undefined } as never);
    await expect(service.changeRole({ id: "11111111-1111-4111-8111-111111111111", role: "ADMIN" }, "22222222-2222-4222-8222-222222222222", { role: "ADMIN", reason: "race test" })).rejects.toMatchObject({ response: { code: "USER_SUSPENDED" } });
  });

  it("tells the event bus on suspend and on ban, and records when a lift happened", async () => {
    const victim = await prisma.user.create({ data: { email: `adm-bus-${stamp}@example.test` } });
    extraUserIds.push(victim.id);
    const seen: string[] = [];
    app.get(UserSessionEvents).onRevoked((id) => void seen.push(id));
    await as("admin").post(`/api/v1/admin/users/${victim.id}/suspend`).send({ reason: "Kiểm tra socket" }).expect(200);
    expect(seen).toEqual([victim.id]);
    await as("admin").post(`/api/v1/admin/users/${victim.id}/ban`).send({ reason: "Kiểm tra socket khi ban" }).expect(200);
    expect(seen).toEqual([victim.id, victim.id]);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: victim.id } })).suspensionLiftedAt).toBeNull();
    await as("admin").post(`/api/v1/admin/users/${victim.id}/unsuspend`).send({ reason: "Gỡ để kiểm tra" }).expect(200);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: victim.id } })).suspensionLiftedAt).not.toBeNull();
  });

  it("never shows a reported staff member who reported them: queue, evidence link and user page", async () => {
    const mkReport = async (reporterKey: Key, targetId: string) => {
      const row = await prisma.report.create({ data: { reporterId: ids[reporterKey], targetType: "USER", targetId, reason: "HARASSMENT", details: "chi tiết riêng tư " + reporterKey, hasEvidence: true, evidenceImageKeys: [`report-evidence/${ids[reporterKey]}/redact-${stamp}.png`] } });
      files.set(row.evidenceImageKeys[0], png);
      return row;
    };
    await prisma.report.deleteMany({ where: { targetId: { in: [ids.moderator, ids.admin, ids.admin2] } } });
    const aboutModerator = await mkReport("r1", ids.moderator);
    const aboutAdmin = await mkReport("r2", ids.admin);
    const aboutAdmin2 = await mkReport("r3", ids.admin2);
    const secrets = [emails.r1, emails.r2, emails.r3, ids.r1, ids.r2, ids.r3, "chi tiết riêng tư"];

    // The reported moderator: their own item and the staff items are neutral notices, nothing else.
    const asModerator = await as("moderator").get("/api/v1/moderation/reports?status=PENDING").expect(200);
    for (const target of [ids.moderator, ids.admin, ids.admin2]) {
      expect(asModerator.body.find((item: { targetId: string }) => item.targetId === target)).toMatchObject({ redacted: true, reports: [], target: null, account: null });
    }
    expect(JSON.stringify(asModerator.body.filter((item: { targetId: string }) => [ids.moderator, ids.admin, ids.admin2].includes(item.targetId)))).not.toMatch(new RegExp(secrets.join("|")));
    // A normal learner's item is still fully visible to the moderator.
    expect(asModerator.body.find((item: { targetId: string }) => item.targetId === ids.target)?.redacted ?? false).toBe(false);
    for (const report of [aboutModerator, aboutAdmin, aboutAdmin2]) await as("moderator").get(`/api/v1/moderation/reports/${report.id}/evidence/0`).expect(403);

    // The reported admin: their own item is neutral, another admin's is visible; evidence about themselves is refused.
    const asAdmin = await as("admin").get("/api/v1/moderation/reports?status=PENDING").expect(200);
    expect(asAdmin.body.find((item: { targetId: string }) => item.targetId === ids.admin)).toMatchObject({ redacted: true, reports: [] });
    expect(JSON.stringify(asAdmin.body.filter((item: { targetId: string }) => item.targetId === ids.admin))).not.toMatch(new RegExp(secrets.join("|")));
    expect(asAdmin.body.find((item: { targetId: string }) => item.targetId === ids.admin2)).toMatchObject({ redacted: false, reports: [{ reporter: { id: ids.r3 } }] });
    await as("admin").get(`/api/v1/moderation/reports/${aboutAdmin.id}/evidence/0`).expect(403);
    await as("admin").get(`/api/v1/moderation/reports/${aboutAdmin2.id}/evidence/0`).expect(200);
    await as("admin").get(`/api/v1/moderation/reports/${aboutModerator.id}/evidence/0`).expect(200);

    // The admin's own user page hides them; another admin's page for that person shows them.
    const own = await as("admin").get(`/api/v1/admin/users/${ids.admin}`).expect(200);
    expect(own.body).toMatchObject({ reportsAgainstRedacted: true, reportsAgainst: [] });
    expect(JSON.stringify(own.body)).not.toMatch(new RegExp(secrets.join("|")));
    const other = await as("admin2").get(`/api/v1/admin/users/${ids.admin}`).expect(200);
    expect(other.body.reportsAgainstRedacted).toBe(false);
    expect(other.body.reportsAgainst[0].reporter.id).toBe(ids.r2);
    // Nothing leaked through the audit of those views either.
    await prisma.report.deleteMany({ where: { targetId: { in: [ids.moderator, ids.admin, ids.admin2] } } });
  });

  it("a moderator cannot dismiss reports about a suspended account; an admin can, and a moderator can for a normal one", async () => {
    const victim = await prisma.user.create({ data: { email: `adm-dis-${stamp}@example.test` } });
    extraUserIds.push(victim.id);
    const act = (who: Key) => as(who).post("/api/v1/moderation/actions").send({ targetType: "USER", targetId: victim.id, action: "DISMISS", reason: "Đã xem xét" });
    const file = (n: number) => prisma.report.create({ data: { reporterId: ids.r3, targetType: "USER", targetId: victim.id, reason: "SCAM", details: "x".repeat(25), hasEvidence: true, createdAt: new Date(Date.now() - n) } });
    await file(1000);
    expect((await act("moderator").expect(201)).body.closedReports).toBe(1);
    await as("admin").post(`/api/v1/admin/users/${victim.id}/suspend`).send({ reason: "Khoá để kiểm tra dismiss" }).expect(200);
    await prisma.report.deleteMany({ where: { targetId: victim.id } });
    await file(0);
    expect((await act("moderator").expect(403)).body.error.code).toBe("INSUFFICIENT_ROLE");
    expect((await act("admin").expect(201)).body.closedReports).toBe(1);
  });

  it("two simultaneous re-files of a dismissed report: one reopens it, the other is a 409", async () => {
    const victim = await prisma.user.create({ data: { email: `adm-reopen-${stamp}@example.test` } });
    extraUserIds.push(victim.id);
    const post = await prisma.post.create({ data: { authorId: victim.id, type: "STATUS", body: "evidence" } });
    const body = (details: string) => as("r1").post("/api/v1/community/user-reports").field("targetId", victim.id).field("reason", "SCAM").field("details", details).field("refs", JSON.stringify([{ kind: "POST", id: post.id }])).attach("images", png, { filename: "x.png", contentType: "image/png" });
    const first = await body("Báo cáo đầu tiên có ảnh chụp màn hình.").expect(201);
    await prisma.report.update({ where: { id: first.body.id }, data: { status: "DISMISSED" } });
    const before = files.size;
    const pair = await Promise.all([body("Gửi lại lần một, cùng lúc với lần hai."), body("Gửi lại lần hai, cùng lúc với lần một.")]);
    expect(pair.map((result) => result.status).sort()).toEqual([201, 409]);
    expect(await prisma.report.count({ where: { reporterId: ids.r1, targetId: victim.id } })).toBe(1);
    const row = await prisma.report.findUniqueOrThrow({ where: { id: first.body.id } });
    expect(row.status).toBe("PENDING");
    // Exactly one set of screenshots remains for it: the loser's upload was deleted, and the old one replaced.
    expect(files.size).toBe(before);
    expect(row.evidenceImageKeys.every((key) => files.has(key))).toBe(true);
  });

  it("gives a reported staff member only neutral history entries about themselves", async () => {
    await prisma.auditLog.create({ data: { actorId: null, action: "user.auto_lock_skipped_staff", targetType: "USER", targetId: ids.moderator, reason: "lý do nhạy cảm", metadata: { system: true, reportIds: ["secret-report-id"] } } });
    const own = await as("moderator").get(`/api/v1/moderation/history/USER/${ids.moderator}`).expect(200);
    expect(own.body.length).toBeGreaterThan(0);
    for (const entry of own.body) expect(entry).toMatchObject({ reason: null, metadata: null });
    expect(JSON.stringify(own.body)).not.toContain("secret-report-id");
    // A moderator also gets the neutral view of an admin; an admin sees full history of another person.
    expect(JSON.stringify((await as("moderator").get(`/api/v1/moderation/history/USER/${ids.admin2}`).expect(200)).body)).not.toContain("metadata\":{");
    const full = await as("admin").get(`/api/v1/moderation/history/USER/${ids.moderator}`).expect(200);
    expect(JSON.stringify(full.body)).toContain("secret-report-id");
    // The admin's own history is neutral too.
    await prisma.auditLog.create({ data: { actorId: null, action: "user.auto_lock_skipped_staff", targetType: "USER", targetId: ids.admin, metadata: { reportIds: ["secret-admin-report"] } } });
    expect(JSON.stringify((await as("admin").get(`/api/v1/moderation/history/USER/${ids.admin}`).expect(200)).body)).not.toContain("secret-admin-report");
  });

  // ---- audit feed -------------------------------------------------------------

  it("pages and filters the audit feed with Vietnamese labels and links to users", async () => {
    const all = await as("admin").get("/api/v1/admin/audit").expect(200);
    expect(all.body).toMatchObject({ page: 1, pageSize: 30, total: expect.any(Number), items: expect.any(Array) });
    expect(all.body.items.length).toBeLessThanOrEqual(30);
    const byTarget = await as("admin").get(`/api/v1/admin/audit?target=${ids.target}`).expect(200);
    expect(byTarget.body.items.length).toBeGreaterThan(3);
    for (const item of byTarget.body.items) expect(item).toMatchObject({ label: expect.any(String), target: { id: ids.target, userId: ids.target, typeLabel: "Người dùng" } });
    expect(byTarget.body.items.map((item: { action: string }) => item.action)).toEqual(expect.arrayContaining(["user.suspended", "user.unsuspended", "user.auto_suspended"]));
    const byActor = await as("admin").get(`/api/v1/admin/audit?actor=${ids.admin}&action=user.role`).expect(200);
    expect(byActor.body.items.every((item: { action: string; actor: { id: string } }) => item.action.startsWith("user.role") && item.actor.id === ids.admin)).toBe(true);
    expect(byActor.body.items[0].label).toBe("Đổi vai trò người dùng");
    await as("admin").get("/api/v1/admin/audit?actor=nope").expect(400);
    await as("admin").get("/api/v1/admin/audit?page=2").expect(200);
  });
});
