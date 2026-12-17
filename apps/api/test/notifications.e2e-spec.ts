import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { HttpExceptionFilter } from "../src/common/filters/http-exception.filter";
import { EMAIL_PROVIDER, type EmailProvider } from "../src/messaging/email-provider";
import { deviceFromUserAgent } from "../src/notifications/device-label";
import { renderNotification } from "../src/notifications/notification-kinds";
import { localDateAndHour } from "../src/notifications/notifications.service";

const CHROME_WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
const CHROME_WINDOWS_NEXT = CHROME_WINDOWS.replace("140.0.0.0", "141.0.0.0");
const SAFARI_IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const EDGE_WINDOWS = `${CHROME_WINDOWS} Edg/140.0.0.0`;

describe("notification words (NOTIF-02)", () => {
  it("links each result to the page it is about", () => {
    expect(renderNotification("writing.assessed", { attemptId: "a1", taskSlug: "wrt-t2-x", taskTitle: "Remote work", band: 6.5 })).toEqual({
      icon: "writing",
      title: "Bài Writing đã chấm xong",
      body: "Remote work — Band ước tính 6.5",
      href: "/writing/wrt-t2-x/submissions/a1",
    });
    expect(renderNotification("speaking.assessed", { attemptId: "s1", title: "Hometown" }).href).toBe("/speaking/sessions/s1");
    expect(renderNotification("listening.explained", { attemptId: "l1", testSlug: "t1", title: "Test 1", count: 3 })).toMatchObject({
      body: "3 câu trong bài Test 1",
      href: "/listening/t1/attempts/l1",
    });
    expect(renderNotification("reading.explained", { clientRef: "c 1", lessonSlug: "r1", count: 1 }).href).toBe("/reading/r1/attempts/c%201");
    expect(renderNotification("vocabulary.due", { count: 12 }).title).toBe("Có 12 từ vựng đến hạn ôn");
  });

  it("leaves the band out when there is none, and survives an unknown kind", () => {
    expect(renderNotification("writing.assessed", { attemptId: "a", taskSlug: "s", taskTitle: "T", band: null }).body).toBe("T");
    expect(renderNotification("something.else", {}).href).toBeNull();
  });
});

describe("device labels", () => {
  it("names browser and OS, ignoring versions", () => {
    expect(deviceFromUserAgent(CHROME_WINDOWS)).toEqual({ key: "Chrome|Windows", label: "Chrome trên Windows" });
    expect(deviceFromUserAgent(CHROME_WINDOWS_NEXT).key).toBe("Chrome|Windows");
    expect(deviceFromUserAgent(EDGE_WINDOWS).label).toBe("Edge trên Windows");
    expect(deviceFromUserAgent(SAFARI_IPHONE).label).toBe("Safari trên iOS");
    expect(deviceFromUserAgent(null).key).toBe("Trình duyệt khác|hệ điều hành khác");
  });
});

describe("local reminder time", () => {
  it("reads the date and hour in the learner's time zone", () => {
    const at = new Date("2026-10-01T23:30:00Z");
    expect(localDateAndHour(at, "Asia/Ho_Chi_Minh")).toEqual({ date: "2026-10-02", hour: 6 });
    expect(localDateAndHour(at, "UTC")).toEqual({ date: "2026-10-01", hour: 23 });
    expect(localDateAndHour(at, "Not/AZone")).toEqual({ date: "2026-10-02", hour: 6 });
  });
});

/**
 * Against a real database: the bell's API, grouping, ownership, the new
 * sign-in notice and the vocabulary reminder. Runs only when
 * TEST_DATABASE_URL points at a migrated database (CI has none):
 *   TEST_DATABASE_URL=postgresql://… npx vitest run test/notifications.e2e-spec.ts
 */
const DATABASE_URL = process.env.TEST_DATABASE_URL;

describe.skipIf(!DATABASE_URL)("in-app notifications (NOTIF-02, real database)", () => {
  const provider: EmailProvider = { send: async () => undefined };
  let app: INestApplication;
  let service: import("../src/notifications/notifications.service").NotificationsService;
  let prisma: import("../src/prisma/prisma.service").PrismaService;
  const original = { DATABASE_URL: process.env.DATABASE_URL, AUTH_EMAIL_VERIFICATION: process.env.AUTH_EMAIL_VERIFICATION };
  const http = () => request(app.getHttpServer());
  const stamp = Date.now();
  const learner = { email: `notif-a-${stamp}@example.com`, password: "notif-test-password-1" };
  const other = { email: `notif-b-${stamp}@example.com`, password: "notif-test-password-2" };
  let cookie = "";
  let otherCookie = "";
  let userId = "";

  const signUp = async (account: { email: string; password: string }, userAgent: string) => {
    const response = await http().post("/api/v1/auth/register").set("User-Agent", userAgent).send({ ...account, acceptTerms: true }).expect(201);
    // ACC-10: signing up records the accepted Terms version.
    expect((await prisma.user.findUnique({ where: { id: response.body.id as string } }))?.termsVersion).toBeTruthy();
    return { cookie: String(response.headers["set-cookie"]).split(";")[0], id: response.body.id as string };
  };

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.AUTH_EMAIL_VERIFICATION = "optional";
    const { AppModule } = await import("../src/app.module");
    const { NotificationsService } = await import("../src/notifications/notifications.service");
    const { PrismaService } = await import("../src/prisma/prisma.service");
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EMAIL_PROVIDER).useValue(provider).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("/api/v1");
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
    service = app.get(NotificationsService);
    prisma = app.get(PrismaService);

    const a = await signUp(learner, CHROME_WINDOWS);
    cookie = a.cookie;
    userId = a.id;
    otherCookie = (await signUp(other, CHROME_WINDOWS)).cookie;
  });

  afterAll(async () => {
    await prisma?.user.deleteMany({ where: { email: { in: [learner.email, other.email] } } });
    await prisma?.vocabularyItem.deleteMany({ where: { normalizedTerm: "notif-test-term" } });
    await app?.close();
    process.env.DATABASE_URL = original.DATABASE_URL;
    if (original.AUTH_EMAIL_VERIFICATION === undefined) delete process.env.AUTH_EMAIL_VERIFICATION;
    else process.env.AUTH_EMAIL_VERIFICATION = original.AUTH_EMAIL_VERIFICATION;
  });

  it("starts empty: the first browser of a new account is remembered silently", async () => {
    const response = await http().get("/api/v1/notifications").set("Cookie", cookie).expect(200);
    expect(response.body).toMatchObject({ items: [], unreadCount: 0 });
  });

  it("the same browser after an update is not new; another one is", async () => {
    await http().post("/api/v1/auth/login").set("User-Agent", CHROME_WINDOWS_NEXT).send(learner).expect(200);
    expect((await http().get("/api/v1/notifications/unread-count").set("Cookie", cookie).expect(200)).body).toEqual({ unreadCount: 0 });

    await http().post("/api/v1/auth/login").set("User-Agent", SAFARI_IPHONE).send(learner).expect(200);
    const list = await http().get("/api/v1/notifications").set("Cookie", cookie).expect(200);
    expect(list.body.unreadCount).toBe(1);
    expect(list.body.items[0]).toMatchObject({ category: "SECURITY", title: "Đăng nhập mới vào tài khoản", body: expect.stringContaining("Safari trên iOS") });
  });

  it("groups by key: an unread grouped notification grows instead of repeating", async () => {
    const send = () =>
      service.notify({
        userId,
        category: "REQUESTED",
        kind: "reading.explained",
        payload: { clientRef: "c1", lessonSlug: "r1", title: "Lesson", count: 1 },
        groupKey: "reading.explained:c1",
        merge: (previous) => ({ ...previous, count: (previous.count as number) + 1 }),
      });
    await send();
    await send();
    const list = await http().get("/api/v1/notifications").set("Cookie", cookie).expect(200);
    const grouped = list.body.items.filter((item: { kind: string }) => item.kind === "reading.explained");
    expect(grouped).toHaveLength(1);
    expect(grouped[0].body).toBe("2 câu trong bài Lesson");
  });

  it("marks read — only the caller's own", async () => {
    const list = await http().get("/api/v1/notifications").set("Cookie", cookie).expect(200);
    const firstId = list.body.items[0].id as string;
    // Someone else cannot mark it read.
    await http().post("/api/v1/notifications/read").set("Cookie", otherCookie).send({ ids: [firstId] }).expect(200);
    expect((await http().get("/api/v1/notifications/unread-count").set("Cookie", cookie)).body.unreadCount).toBe(2);

    expect((await http().post("/api/v1/notifications/read").set("Cookie", cookie).send({ ids: [firstId] }).expect(200)).body).toEqual({ unreadCount: 1 });
    expect((await http().post("/api/v1/notifications/read").set("Cookie", cookie).send({ all: true }).expect(200)).body).toEqual({ unreadCount: 0 });
    await http().get("/api/v1/notifications").expect(401);
  });

  it("vocabulary reminders: off by default, then at most once a local day, only with words due", async () => {
    expect((await http().get("/api/v1/notifications/preferences").set("Cookie", cookie).expect(200)).body).toEqual({
      vocabularyDue: { enabled: false, preferredHour: 8, timeZone: "Asia/Ho_Chi_Minh" },
    });
    // One word saved and never reviewed — due now. Nothing is sent while the
    // reminder is off, words or not.
    const vocabularyItem = await prisma.vocabularyItem.upsert({
      where: { normalizedTerm: "notif-test-term" },
      create: { term: "notif-test-term", normalizedTerm: "notif-test-term" },
      update: {},
      select: { id: true },
    });
    await prisma.savedVocabularyItem.create({ data: { userId, vocabularyItemId: vocabularyItem.id, clientItemId: `notif-${stamp}` } });
    const morning = new Date("2026-10-02T02:00:00Z"); // 09:00 in Ho Chi Minh City
    expect(await service.sendVocabularyReminders(morning)).toBe(0);

    await http()
      .put("/api/v1/notifications/preferences")
      .set("Cookie", cookie)
      .send({ vocabularyDue: { enabled: true, preferredHour: 8, timeZone: "Asia/Ho_Chi_Minh" } })
      .expect(200);
    await http().put("/api/v1/notifications/preferences").set("Cookie", cookie).send({ vocabularyDue: { enabled: true, preferredHour: 8, timeZone: "Mars/Base" } }).expect(400);

    expect(await service.sendVocabularyReminders(new Date("2026-10-01T23:30:00Z"))).toBe(0); // 06:30 local: too early
    expect(await service.sendVocabularyReminders(morning)).toBe(1);
    expect(await service.sendVocabularyReminders(morning)).toBe(0); // already today
    const list = await http().get("/api/v1/notifications").set("Cookie", cookie).expect(200);
    expect(list.body.items[0]).toMatchObject({ kind: "vocabulary.due", href: "/vocabulary" });
  });

  it("changing the password is a security notice", async () => {
    const login = await http().post("/api/v1/auth/login").set("User-Agent", CHROME_WINDOWS).send(learner).expect(200);
    const session = String(login.headers["set-cookie"]).split(";")[0];
    await http()
      .post("/api/v1/auth/password")
      .set("Cookie", session)
      .set("Origin", "http://localhost:3000")
      .send({ currentPassword: learner.password, newPassword: "notif-test-password-new" })
      .expect(204);
    const after = await http().post("/api/v1/auth/login").set("User-Agent", CHROME_WINDOWS).send({ ...learner, password: "notif-test-password-new" }).expect(200);
    const list = await http().get("/api/v1/notifications").set("Cookie", String(after.headers["set-cookie"]).split(";")[0]).expect(200);
    expect(list.body.items.some((item: { kind: string }) => item.kind === "security.password-changed")).toBe(true);
  });
});
