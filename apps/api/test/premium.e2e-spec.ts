import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Test } from "@nestjs/testing";
import { HttpException, type INestApplication } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { HttpExceptionFilter } from "../src/common/filters/http-exception.filter";
import { AUTHENTICATED_USER_PROVIDER, type AuthenticatedUser } from "../src/auth/current-user";
import { EMAIL_PROVIDER, type EmailProvider } from "../src/messaging/email-provider";
import { PaymentsService } from "../src/payments/payments.service";
import { PAYMENT_PROVIDER, PayosPaymentProvider, UnavailablePaymentProvider, type PayosConfig } from "../src/payments/payment-provider";
import { premiumRows, sumRows } from "../src/payments/payments.rules";
import { signPayos, payosSignatureString } from "../src/payments/payos.rules";
import { PrismaService } from "../src/prisma/prisma.service";
import { renderNotification } from "../src/notifications/notification-kinds";
import { canBuy, capFor, dailyLimitError, extendPeriod, tierOf } from "../src/premium/entitlement.rules";
import { EntitlementService } from "../src/premium/entitlement.service";
import { AI_DAILY_CAPS, AI_FEATURES, PREMIUM_PLAN, type AiFeature } from "../src/premium/premium.config";
import { entitlementsFor } from "./support/entitlements";
import { FakePaymentProvider } from "./support/fake-payment-provider";

// PREM-01 — the Premium tier: pure rules first, then every AI cap, then the HTTP surface against an in-memory
// database, then (when TEST_DATABASE_URL points at a migrated local database) the money path against Postgres.

const NOW = new Date("2026-12-11T10:00:00Z");
const DAY = 86_400_000;

describe("tier rules (PREM-01)", () => {
  it("makes admins, moderators and TEACHERS staff, whatever grants they hold", () => {
    for (const role of ["ADMIN", "MODERATOR", "TEACHER"]) {
      expect(tierOf(role, null, NOW)).toBe("STAFF");
      expect(tierOf(role, new Date(NOW.getTime() + DAY), NOW)).toBe("STAFF");
    }
  });

  it("makes a learner Premium only while the latest grant has not ended", () => {
    expect(tierOf("LEARNER", null, NOW)).toBe("FREE");
    expect(tierOf("LEARNER", new Date(NOW.getTime() + 1), NOW)).toBe("PREMIUM");
    // Expiry is exact: at the very instant it ends, the learner is Free.
    expect(tierOf("LEARNER", new Date(NOW.getTime()), NOW)).toBe("FREE");
    expect(tierOf("LEARNER", new Date(NOW.getTime() - 1), NOW)).toBe("FREE");
    expect(tierOf(undefined, new Date(NOW.getTime() + DAY), NOW)).toBe("FREE");
  });

  it("continues a renewal from the current expiry, and starts from now when nothing runs", () => {
    const end = new Date(NOW.getTime() + 10 * DAY);
    expect(extendPeriod(NOW, end, 30)).toEqual({ startsAt: end, endsAt: new Date(NOW.getTime() + 40 * DAY) });
    expect(extendPeriod(NOW, null, 30)).toEqual({ startsAt: NOW, endsAt: new Date(NOW.getTime() + 30 * DAY) });
    const lapsed = new Date(NOW.getTime() - 5 * DAY);
    expect(extendPeriod(NOW, lapsed, 30)).toEqual({ startsAt: NOW, endsAt: new Date(NOW.getTime() + 30 * DAY) });
  });

  it("refuses staff, and a renewal that would run more than a year ahead", () => {
    expect(canBuy("STAFF", NOW, null)).toMatchObject({ ok: false, code: "PREMIUM_INCLUDED" });
    expect(canBuy("FREE", NOW, null)).toEqual({ ok: true });
    expect(canBuy("PREMIUM", NOW, new Date(NOW.getTime() + 335 * DAY))).toEqual({ ok: true });
    expect(canBuy("PREMIUM", NOW, new Date(NOW.getTime() + 336 * DAY))).toMatchObject({ ok: false, code: "PREMIUM_MAX_AHEAD" });
  });

  it("pins the caps table exactly as decided, and never gives Free more than Premium", () => {
    expect(AI_DAILY_CAPS.FREE).toEqual({
      READING_EXPLANATION: 5,
      LISTENING_EXPLANATION: 5,
      TUTOR_MESSAGE: 10,
      WRITING_ASSESSMENT: 1,
      SPEAKING_ASSESSMENT: 1,
      PARAPHRASE_MAP: 3,
      SENTENCE_UPGRADE: 5,
      EXAMINER_FOLLOW_UP: 6,
      AI_COACH: 0,
    });
    expect(AI_DAILY_CAPS.PREMIUM).toEqual({
      READING_EXPLANATION: 30,
      LISTENING_EXPLANATION: 30,
      TUTOR_MESSAGE: 40,
      WRITING_ASSESSMENT: 10,
      SPEAKING_ASSESSMENT: 10,
      PARAPHRASE_MAP: 40,
      SENTENCE_UPGRADE: 30,
      EXAMINER_FOLLOW_UP: 40,
      AI_COACH: 3,
    });
    for (const feature of AI_FEATURES) {
      expect(AI_DAILY_CAPS.FREE[feature]).toBeLessThanOrEqual(AI_DAILY_CAPS.PREMIUM[feature]);
      expect(capFor("STAFF", feature)).toBe(AI_DAILY_CAPS.PREMIUM[feature]);
      expect(capFor("PREMIUM", feature)).toBe(AI_DAILY_CAPS.PREMIUM[feature]);
      expect(capFor("FREE", feature)).toBe(AI_DAILY_CAPS.FREE[feature]);
    }
    expect(PREMIUM_PLAN).toMatchObject({ priceVnd: 10_000, days: 30 });
  });

  it("describes a refusal so the client can offer an upgrade to Free learners only", () => {
    const free = dailyLimitError("TUTOR_MESSAGE", "FREE");
    expect(free.status).toBe(429);
    expect(free.body).toMatchObject({ code: "AI_DAILY_LIMIT", details: { feature: "TUTOR_MESSAGE", limit: 10, tier: "FREE", upgradable: true, upgradeUrl: "/premium" } });
    const premium = dailyLimitError("TUTOR_MESSAGE", "PREMIUM");
    expect(premium.body.details).toEqual({ feature: "TUTOR_MESSAGE", limit: 40, tier: "PREMIUM", upgradable: false, upgradeUrl: null });
    expect(dailyLimitError("TUTOR_MESSAGE", "STAFF").body.details.upgradable).toBe(false);
  });

  it("writes the Premium ledger rows to sum to zero, with no tutor row", () => {
    const rows = premiumRows(10_000);
    expect(rows).toEqual([
      { account: "LEARNER", type: "CHARGE", amountVnd: -10_000 },
      { account: "PLATFORM", type: "COMMISSION", amountVnd: 10_000 },
    ]);
    expect(sumRows(rows)).toBe(0);
  });

  it("renders the activation and the late-payment notices in Vietnamese without ids", () => {
    const activated = renderNotification("premium.activated", { premiumUntil: "2027-01-10T00:00:00.000Z", days: 30, amountVnd: 10_000 });
    expect(activated).toMatchObject({ title: "Premium đã được kích hoạt", href: "/premium" });
    expect(activated.body).toContain("10/01/2027");
    const late = renderNotification("payment.refunded", { product: "PREMIUM", manual: true, amountVnd: 10_000 });
    expect(late.title).toContain("Premium");
    expect(late.body).toContain("hết hạn");
  });
});

// --- the caps, feature by feature ----------------------------------------------------

describe("EntitlementService caps (PREM-01)", () => {
  const code = async (promise: Promise<unknown>) => {
    try {
      await promise;
      return null;
    } catch (error) {
      return error as HttpException;
    }
  };

  it.each(AI_FEATURES.filter((feature) => feature !== "AI_COACH"))("%s: Free is refused at its cap with details, Premium and staff go on", async (feature: AiFeature) => {
    const free = AI_DAILY_CAPS.FREE[feature];
    const premium = AI_DAILY_CAPS.PREMIUM[feature];

    // Free: one below the cap passes, the cap itself is refused.
    await entitlementsFor("FREE").assertUnder("u", feature, async () => free - 1);
    const refused = await code(entitlementsFor("FREE").assertUnder("u", feature, async () => free));
    expect(refused?.getStatus()).toBe(429);
    expect(refused?.getResponse()).toMatchObject({ code: "AI_DAILY_LIMIT", details: { feature, limit: free, tier: "FREE", upgradable: true, upgradeUrl: "/premium" } });

    // Premium, staff (admin, moderator, TEACHER): the same usage is fine, the premium cap is the wall.
    for (const entitlements of [entitlementsFor("PREMIUM"), entitlementsFor("STAFF", "ADMIN"), entitlementsFor("STAFF", "MODERATOR"), entitlementsFor("STAFF", "TEACHER")]) {
      await entitlements.assertUnder("u", feature, async () => free);
      const wall = await code(entitlements.assertUnder("u", feature, async () => premium));
      expect(wall?.getResponse()).toMatchObject({ details: { limit: premium, upgradable: false, upgradeUrl: null } });
    }
  });

  it("falls back to the Free caps, never to more, when the plan cannot be read", async () => {
    const broken = new EntitlementService({ user: { findUnique: async () => Promise.reject(new Error("db down")) } } as never);
    expect(await broken.resolve("u")).toMatchObject({ tier: "FREE" });
    expect((await code(broken.assertUnder("u", "TUTOR_MESSAGE", async () => 10)))?.getStatus()).toBe(429);
  });

  it("treats an expired grant as Free at once, and an unknown user as Free", async () => {
    const lapsed = new EntitlementService({ user: { findUnique: async () => ({ role: "LEARNER", premiumGrants: [{ endsAt: new Date(Date.now() - 1000) }] }) } } as never);
    expect((await lapsed.resolve("u")).tier).toBe("FREE");
    const nobody = new EntitlementService({ user: { findUnique: async () => null } } as never);
    expect((await nobody.resolve("u")).tier).toBe("FREE");
  });

  it("keeps no cap number outside premium.config.ts", () => {
    const walk = (dir: string): string[] => readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? (name === "generated" ? [] : walk(join(dir, name))) : name.endsWith(".ts") ? [join(dir, name)] : []));
    const offenders = walk(join(__dirname, "..", "src")).filter((file) => !file.endsWith("premium.config.ts") && /\bDAILY_[A-Z_]*LIMIT\b\s*=\s*\d+/.test(readFileSync(file, "utf8")));
    expect(offenders).toEqual([]);
  });
});

describe("the AI services read their cap from the entitlement (PREM-01)", () => {
  type Counter = { calls: unknown[] };

  it("tutor: 10 messages stop a Free learner (429 with details), a Premium learner goes on to the AI", async () => {
    const { TutorService } = await import("../src/tutor/tutor.service");
    const prisma = {
      tutorConversation: { findFirst: async () => ({ id: "c1", title: null, messages: [] }), update: async () => ({}) },
      tutorMessage: { count: async () => 10, create: async () => ({}) },
      $transaction: async () => [],
    };
    const ai = { isConfigured: true, generate: async () => Promise.reject(new Error("reached the AI")) };
    const send = (entitlements: EntitlementService) => new TutorService(prisma as never, ai as never, {} as never, entitlements).send("u1", "c1", "hello", null).catch((error: unknown) => error);
    const free = (await send(entitlementsFor("FREE"))) as HttpException;
    expect(free.getStatus()).toBe(429);
    expect(free.getResponse()).toMatchObject({ code: "AI_DAILY_LIMIT", details: { feature: "TUTOR_MESSAGE", limit: 10, tier: "FREE", upgradeUrl: "/premium" } });
    // Premium: 10 used is under 40, so the request reaches the AI (which fails here, as AI_FAILED, not a 429).
    expect(((await send(entitlementsFor("PREMIUM"))) as HttpException).getStatus()).toBe(502);
    expect(((await send(entitlementsFor("STAFF", "TEACHER"))) as HttpException).getStatus()).toBe(502);
  });

  it("listening counts only Listening explanations; reading counts only Reading ones", async () => {
    const { ListeningExplanationsService } = await import("../src/listening/explanations/listening-explanations.service");
    const { ReadingExplanationsService } = await import("../src/reading/explanations/reading-explanations.service");
    const seen: Counter = { calls: [] };
    const prisma = { answerExplanation: { count: async (args: unknown) => (seen.calls.push(args), 0) } };
    const ai = { isConfigured: false, generate: async () => null };
    const listening = new ListeningExplanationsService(prisma as never, ai as never, {} as never, entitlementsFor("FREE")) as unknown as { assertUnderDailyLimit(userId: string): Promise<void> };
    await listening.assertUnderDailyLimit("u1");
    expect(seen.calls[0]).toMatchObject({ where: { requestedById: "u1", skill: "LISTENING" } });
    const reading = new ReadingExplanationsService(prisma as never, ai as never, {} as never, entitlementsFor("FREE")) as unknown as { assertUnderDailyLimit(userId: string): Promise<void> };
    await reading.assertUnderDailyLimit("u1");
    expect(seen.calls[1]).toMatchObject({ where: { requestedById: "u1", skill: "READING" } });
  });

  it("explanations: 5 used refuses a Free learner but not a Premium one", async () => {
    const { ListeningExplanationsService } = await import("../src/listening/explanations/listening-explanations.service");
    const prisma = { answerExplanation: { count: async () => 5 } };
    const ai = { isConfigured: false, generate: async () => null };
    const under = (entitlements: EntitlementService) => (new ListeningExplanationsService(prisma as never, ai as never, {} as never, entitlements) as unknown as { assertUnderDailyLimit(userId: string): Promise<void> }).assertUnderDailyLimit("u1");
    await expect(under(entitlementsFor("FREE"))).rejects.toMatchObject({ status: 429 });
    await expect(under(entitlementsFor("PREMIUM"))).resolves.toBeUndefined();
  });

  it("writing, speaking and paraphrase use their own feature and counter", async () => {
    const { WritingAssessmentService } = await import("../src/writing/assessment/writing-assessment.service");
    const { SpeakingAiAssessmentService } = await import("../src/speaking/assessment/speaking-ai-assessment.service");
    const { ParaphraseMapsService } = await import("../src/reading/paraphrase/paraphrase-maps.service");
    const ai = { isConfigured: false, generate: async () => null };
    const prisma = {
      writingAssessment: { count: async () => 1 },
      speakingAssessment: { count: async () => 1 },
      readingParaphraseMap: { count: async () => 3 },
    };
    const call = (service: unknown) => (service as { assertUnderDailyLimit(userId: string): Promise<void> }).assertUnderDailyLimit("u1");
    const writing = (e: EntitlementService) => call(new WritingAssessmentService(prisma as never, ai as never, {} as never, e));
    const speaking = (e: EntitlementService) => call(new SpeakingAiAssessmentService(prisma as never, ai as never, {} as never, e));
    const paraphrase = (e: EntitlementService) => call(new ParaphraseMapsService(prisma as never, ai as never, e));
    for (const run of [writing, speaking, paraphrase]) {
      await expect(run(entitlementsFor("FREE"))).rejects.toMatchObject({ status: 429 });
      await expect(run(entitlementsFor("PREMIUM"))).resolves.toBeUndefined();
      await expect(run(entitlementsFor("STAFF", "TEACHER"))).resolves.toBeUndefined();
    }
  });

  it("sentence upgrade: the remaining count and the refusal both follow the tier", async () => {
    const { SentenceUpgradeService } = await import("../src/writing/upgrade/sentence-upgrade.service");
    const prisma = { writingSentenceUpgrade: { count: async () => 5 } };
    const make = (e: EntitlementService) => new SentenceUpgradeService(prisma as never, { isConfigured: false } as never, e) as unknown as { assertUnderDailyLimit(userId: string): Promise<void> };
    await expect(make(entitlementsFor("FREE")).assertUnderDailyLimit("u1")).rejects.toMatchObject({ status: 429 });
    await expect(make(entitlementsFor("PREMIUM")).assertUnderDailyLimit("u1")).resolves.toBeUndefined();
    expect(await entitlementsFor("FREE").remaining("u1", "SENTENCE_UPGRADE", async () => 5)).toBe(0);
    expect(await entitlementsFor("PREMIUM").remaining("u1", "SENTENCE_UPGRADE", async () => 5)).toBe(25);
  });

  it("speaking examiner: beyond 6 AI follow-ups a Free learner silently gets the scripted question (no error)", async () => {
    const { ExaminerService } = await import("../src/speaking/examiner/examiner.service");
    const prisma = { speakingExaminerTurn: { count: async () => 6 } };
    const make = (e: EntitlementService) => new ExaminerService(prisma as never, {} as never, {} as never, {} as never, e) as unknown as { underDailyLimit(userId: string): Promise<boolean> };
    expect(await make(entitlementsFor("FREE")).underDailyLimit("u1")).toBe(false);
    expect(await make(entitlementsFor("PREMIUM")).underDailyLimit("u1")).toBe(true);
    expect(await make(entitlementsFor("STAFF", "TEACHER")).underDailyLimit("u1")).toBe(true);
    const fiveUsed = new ExaminerService({ speakingExaminerTurn: { count: async () => 5 } } as never, {} as never, {} as never, {} as never, entitlementsFor("FREE")) as unknown as { underDailyLimit(userId: string): Promise<boolean> };
    expect(await fiveUsed.underDailyLimit("u1")).toBe(true);
  });
});

// --- HTTP, in-memory ------------------------------------------------------------------

const LEARNER: AuthenticatedUser = { id: "0192f3a4-0000-7000-8000-0000000000d1", role: "LEARNER" };
const PREMIUM_LEARNER: AuthenticatedUser = { id: "0192f3a4-0000-7000-8000-0000000000d2", role: "LEARNER" };
const TEACHER: AuthenticatedUser = { id: "0192f3a4-0000-7000-8000-0000000000d3", role: "TEACHER" };
const ADMIN: AuthenticatedUser = { id: "0192f3a4-0000-7000-8000-0000000000d4", role: "ADMIN" };

type Row = Record<string, unknown>;

function makeFakePrisma() {
  const orders: Row[] = [];
  const grants: Row[] = [{ userId: PREMIUM_LEARNER.id, endsAt: new Date(Date.now() + 10 * DAY) }];
  const roles = new Map<string, string>([[TEACHER.id, "TEACHER"], [ADMIN.id, "ADMIN"]]);
  const fake = {
    orders,
    grants,
    user: {
      findUnique: ({ where }: { where: { id: string } }) => {
        const mine = grants.filter((grant) => grant.userId === where.id).sort((a, b) => (b.endsAt as Date).getTime() - (a.endsAt as Date).getTime());
        return Promise.resolve({ role: roles.get(where.id) ?? "LEARNER", premiumGrants: mine.slice(0, 1).map((grant) => ({ endsAt: grant.endsAt })) });
      },
    },
    order: {
      count: ({ where }: { where: { learnerId: string; createdAt: { gte: Date } } }) => Promise.resolve(orders.filter((order) => order.learnerId === where.learnerId && (order.createdAt as Date) >= where.createdAt.gte).length),
      findFirst: ({ where }: { where: { learnerId: string } }) => Promise.resolve(orders.filter((order) => order.learnerId === where.learnerId && order.status === "PENDING" && (order.expiresAt as Date) > new Date()).slice(-1)[0] ?? null),
      findMany: ({ where }: { where: { learnerId: string; status: string } }) => Promise.resolve(orders.filter((order) => order.learnerId === where.learnerId && order.status === where.status)),
      updateMany: ({ where, data }: { where: { id: string | { in: string[] }; status?: string }; data: Row }) => {
        const ids = typeof where.id === "string" ? [where.id] : where.id.in;
        const hit = orders.filter((order) => ids.includes(order.id as string) && (!where.status || order.status === where.status));
        hit.forEach((order) => Object.assign(order, data));
        return Promise.resolve({ count: hit.length });
      },
      create: ({ data }: { data: Row }) => {
        const row = { id: `order-${orders.length + 1}`, status: "PENDING", createdAt: new Date(), ...data };
        orders.push(row);
        return Promise.resolve({ id: row.id });
      },
      update: ({ where, data }: { where: { id: string }; data: Row }) => {
        const row = orders.find((order) => order.id === where.id)!;
        Object.assign(row, data);
        return Promise.resolve(row);
      },
    },
    $queryRaw: () => Promise.resolve([]),
    $transaction: (callback: (tx: unknown) => unknown) => Promise.resolve(callback(fake)),
  };
  return fake;
}

function withInertDefaults<T extends object>(fake: T): T {
  const inert = new Proxy(() => undefined, { get: (_target, property) => (property === "then" ? undefined : () => Promise.resolve({ count: 0 })) });
  return new Proxy(fake, { get: (target, property, receiver) => (property in target ? Reflect.get(target, property, receiver) : property === "then" ? undefined : inert) });
}

describe("Premium over HTTP (e2e, in-memory database)", () => {
  let app: INestApplication;
  let fake: ReturnType<typeof makeFakePrisma>;
  let resolvedUser: AuthenticatedUser | null = LEARNER;
  const provider = new FakePaymentProvider("premium-test-secret");
  const originalDatabaseUrl = process.env.DATABASE_URL;
  const http = () => request(app.getHttpServer());
  const post = (path: string) => http().post(path).set("Origin", "http://localhost:3000");

  beforeAll(async () => {
    process.env.DATABASE_URL = "postgresql://ielts_water:ielts_water_dev@localhost:1/ielts_water";
    fake = makeFakePrisma();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(AUTHENTICATED_USER_PROVIDER)
      .useValue({ resolve: () => Promise.resolve(resolvedUser) })
      .overrideProvider(PrismaService)
      .useValue(withInertDefaults(fake))
      .overrideProvider(PAYMENT_PROVIDER)
      .useValue(provider)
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

  it("lists the plan and both caps tables to anyone, with no ids", async () => {
    resolvedUser = null;
    const response = await http().get("/api/v1/premium/plans").expect(200);
    expect(response.body).toEqual({ plan: { code: "PREMIUM_30D", priceVnd: 10_000, days: 30 }, purchasable: true, caps: { free: AI_DAILY_CAPS.FREE, premium: AI_DAILY_CAPS.PREMIUM } });
    resolvedUser = LEARNER;
  });

  it("requires sign-in for the learner's plan and for checkout", async () => {
    resolvedUser = null;
    await http().get("/api/v1/premium/me").expect(401);
    await post("/api/v1/premium/checkout").send({}).expect(401);
    resolvedUser = LEARNER;
  });

  it("shows a Free learner, a Premium learner and staff for what they are", async () => {
    resolvedUser = LEARNER;
    expect((await http().get("/api/v1/premium/me").expect(200)).body).toMatchObject({ tier: "FREE", premiumUntil: null, canPurchase: true, pendingCheckout: null, caps: AI_DAILY_CAPS.FREE });
    resolvedUser = PREMIUM_LEARNER;
    const premium = (await http().get("/api/v1/premium/me").expect(200)).body;
    expect(premium).toMatchObject({ tier: "PREMIUM", canPurchase: true, caps: AI_DAILY_CAPS.PREMIUM });
    expect(new Date(premium.premiumUntil).getTime()).toBeGreaterThan(Date.now());
    for (const staff of [TEACHER, ADMIN]) {
      resolvedUser = staff;
      expect((await http().get("/api/v1/premium/me").expect(200)).body).toMatchObject({ tier: "STAFF", premiumUntil: null, canPurchase: false, caps: AI_DAILY_CAPS.PREMIUM });
    }
    resolvedUser = LEARNER;
  });

  it("refuses a body that names a user or an amount (the price is the server's)", async () => {
    resolvedUser = LEARNER;
    for (const body of [{ userId: PREMIUM_LEARNER.id }, { amountVnd: 1 }, { amount: 1 }, { days: 365 }, { plan: "PREMIUM_1Y" }]) {
      const response = await post("/api/v1/premium/checkout").send(body);
      expect(response.status).toBe(400);
    }
    expect(fake.orders).toHaveLength(0);
  });

  it("opens a checkout for the constant price, keeps ids out of the answer, and supersedes the older link", async () => {
    resolvedUser = LEARNER;
    const first = await post("/api/v1/premium/checkout").send({});
    expect(first.status).toBe(201);
    expect(first.body).toMatchObject({ amountVnd: 10_000, days: 30, redirectUrl: expect.stringMatching(/^https:\/\/fake-gateway\.test\//) });
    expect(Object.keys(first.body).sort()).toEqual(["amountVnd", "days", "expiresAt", "redirectUrl"]);
    const order = fake.orders[0];
    expect(order).toMatchObject({ learnerId: LEARNER.id, product: "PREMIUM", premiumDays: 30, amountVnd: 10_000, commissionBps: 10_000, commissionVnd: 10_000, tutorEarningVnd: 0, status: "PENDING" });
    expect(order).not.toHaveProperty("bookingId");
    expect(order.providerReference).toMatch(/^fakepay_/);
    // (the fake gateway puts its own reference in the redirect address; payOS's address carries none of ours)
    expect(JSON.stringify(first.body)).not.toContain(order.id as string);
    expect(JSON.stringify(first.body)).not.toContain(LEARNER.id);

    const me = (await http().get("/api/v1/premium/me").expect(200)).body;
    expect(me.pendingCheckout).toEqual({ expiresAt: expect.any(String) });
    expect(JSON.stringify(me)).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/);

    // A second link cancels the first (a payment that still reaches it is refunded by hand, never granted).
    await post("/api/v1/premium/checkout").send({ plan: "PREMIUM_30D" }).expect(201);
    expect(fake.orders.map((row) => row.status)).toEqual(["CANCELLED", "PENDING"]);
  });

  it("answers 429 CHECKOUT_LIMIT on the sixth link within an hour", async () => {
    resolvedUser = LEARNER;
    const made = fake.orders.length;
    for (let index = made; index < PREMIUM_PLAN.checkoutsPerHour; index += 1) await post("/api/v1/premium/checkout").send({}).expect(201);
    const refused = await post("/api/v1/premium/checkout").send({});
    expect(refused.status).toBe(429);
    expect(refused.body.error).toMatchObject({ code: "CHECKOUT_LIMIT" });
  });

  it("does not sell Premium to staff (409), and says so", async () => {
    for (const staff of [TEACHER, ADMIN]) {
      resolvedUser = staff;
      const refused = await post("/api/v1/premium/checkout").send({});
      expect(refused.status).toBe(409);
      expect(refused.body.error).toMatchObject({ code: "PREMIUM_INCLUDED" });
    }
    expect(fake.orders.some((row) => row.learnerId === TEACHER.id || row.learnerId === ADMIN.id)).toBe(false);
    resolvedUser = LEARNER;
  });

  it("answers 503 PAYMENTS_UNAVAILABLE when no provider is configured, and creates no order", async () => {
    const mutable = provider as unknown as { available: boolean };
    mutable.available = false;
    try {
      resolvedUser = PREMIUM_LEARNER;
      const before = fake.orders.length;
      const refused = await post("/api/v1/premium/checkout").send({});
      expect(refused.status).toBe(503);
      expect(refused.body.error).toMatchObject({ code: "PAYMENTS_UNAVAILABLE" });
      expect(fake.orders).toHaveLength(before);
      expect((await http().get("/api/v1/premium/plans")).body.purchasable).toBe(false);
      expect((await http().get("/api/v1/premium/me")).body.canPurchase).toBe(false);
    } finally {
      mutable.available = true;
      resolvedUser = LEARNER;
    }
  });

  it("fails closed: when the plan cannot be read, checkout answers 503 and creates no order", async () => {
    const entitlements = app.get(EntitlementService, { strict: false }) as { resolveStrict: unknown };
    const real = entitlements.resolveStrict;
    entitlements.resolveStrict = () => Promise.reject(new Error("db down"));
    try {
      resolvedUser = TEACHER; // staff must not be able to buy just because the read failed
      const before = fake.orders.length;
      const response = await post("/api/v1/premium/checkout").send({});
      expect(response.status).toBe(503);
      expect(response.body.error).toMatchObject({ code: "PAYMENTS_UNAVAILABLE" });
      expect(fake.orders).toHaveLength(before);
    } finally {
      entitlements.resolveStrict = real;
      resolvedUser = LEARNER;
    }
  });

  it("cancels a link that was created but came back without a redirect address, and the order with it", async () => {
    const payments = app.get(PaymentsService);
    const target = app.get(PAYMENT_PROVIDER) as { createCheckout: () => Promise<unknown> };
    const real = target.createCheckout;
    const cancelled: unknown[][] = [];
    const realCancel = payments.cancelCheckout;
    payments.cancelCheckout = ((...args: unknown[]) => void cancelled.push(args)) as never;
    target.createCheckout = () => Promise.resolve({ reference: "ref-no-url", redirectUrl: "" });
    try {
      resolvedUser = PREMIUM_LEARNER;
      const response = await post("/api/v1/premium/checkout").send({});
      expect(response.status).toBe(503);
      expect(cancelled).toContainEqual(["fake", "ref-no-url"]);
      expect(fake.orders.filter((row) => row.learnerId === PREMIUM_LEARNER.id).at(-1)).toMatchObject({ status: "CANCELLED" });
    } finally {
      target.createCheckout = real as never;
      payments.cancelCheckout = realCancel;
      resolvedUser = LEARNER;
    }
  });

  it("still cancels the payment link when marking the order CANCELLED fails", async () => {
    const payments = app.get(PaymentsService);
    const target = app.get(PAYMENT_PROVIDER) as { createCheckout: () => Promise<unknown> };
    const realCreate = target.createCheckout;
    const realCancel = payments.cancelCheckout;
    const realUpdateMany = fake.order.updateMany;
    const cancelled: unknown[][] = [];
    payments.cancelCheckout = ((...args: unknown[]) => void cancelled.push(args)) as never;
    // The order cannot keep the reference, and the cleanup update fails as well.
    target.createCheckout = () => Promise.resolve({ reference: "ref-orphan", redirectUrl: "https://fake-gateway.test/pay?ref=ref-orphan" });
    const realUpdate = fake.order.update;
    fake.order.update = () => Promise.reject(new Error("db down"));
    fake.order.updateMany = ((args: { where: { id: string | { in: string[] }; status?: string }; data: Row }) =>
      typeof args.where.id === "string" && args.data.status === "CANCELLED" ? Promise.reject(new Error("db down")) : realUpdateMany(args)) as never;
    try {
      resolvedUser = PREMIUM_LEARNER;
      const response = await post("/api/v1/premium/checkout").send({});
      expect(response.status).toBe(500);
      expect(cancelled).toContainEqual(["fake", "ref-orphan"]);
    } finally {
      target.createCheckout = realCreate as never;
      payments.cancelCheckout = realCancel;
      fake.order.updateMany = realUpdateMany;
      fake.order.update = realUpdate;
      resolvedUser = LEARNER;
    }
  });

  it("re-checks the 365-day cap and the staff rule under the learner's lock, so a grant that landed in between is not sold over", async () => {
    const entitlements = app.get(EntitlementService, { strict: false }) as { resolveStrict: (...args: unknown[]) => Promise<unknown> };
    const real = entitlements.resolveStrict;
    // The first, unlocked read sees a learner with nothing; by the locked re-read a far-ahead grant has landed.
    entitlements.resolveStrict = (userId, now, client) => {
      if (client) return real.call(entitlements, userId, now, client);
      return Promise.resolve({ tier: "FREE", premiumUntil: null, latestEndsAt: null });
    };
    fake.grants.push({ userId: LEARNER.id, endsAt: new Date(Date.now() + 400 * DAY) });
    try {
      resolvedUser = LEARNER;
      const before = fake.orders.length;
      const refused = await post("/api/v1/premium/checkout").send({});
      expect(refused.status).toBe(409);
      expect(refused.body.error).toMatchObject({ code: "PREMIUM_MAX_AHEAD" });
      expect(fake.orders).toHaveLength(before);
    } finally {
      entitlements.resolveStrict = real;
      fake.grants.pop();
      resolvedUser = LEARNER;
    }
  });

  it("answers 503 and creates no order when the locked re-read of the plan fails", async () => {
    const entitlements = app.get(EntitlementService, { strict: false }) as { resolveStrict: (...args: unknown[]) => Promise<unknown> };
    const real = entitlements.resolveStrict;
    // The first, unlocked read works; the one under the learner's lock hits a database error.
    entitlements.resolveStrict = (userId, now, client) => {
      if (client) return Promise.reject(new Error("db down"));
      return real.call(entitlements, userId, now);
    };
    try {
      resolvedUser = LEARNER;
      const before = fake.orders.length;
      const response = await post("/api/v1/premium/checkout").send({});
      expect(response.status).toBe(503);
      expect(response.body.error).toMatchObject({ code: "PAYMENTS_UNAVAILABLE" });
      expect(fake.orders).toHaveLength(before);
    } finally {
      entitlements.resolveStrict = real;
      resolvedUser = LEARNER;
    }
  });

  it("uses the unavailable provider's own refusal as 503, and cancels the order it had created", async () => {
    const real = (app.get(PAYMENT_PROVIDER) as FakePaymentProvider).createCheckout;
    const target = app.get(PAYMENT_PROVIDER) as { createCheckout: () => Promise<unknown> };
    target.createCheckout = () => new UnavailablePaymentProvider().createCheckout();
    try {
      resolvedUser = PREMIUM_LEARNER;
      const response = await post("/api/v1/premium/checkout").send({});
      expect(response.status).toBe(503);
      const mine = fake.orders.filter((row) => row.learnerId === PREMIUM_LEARNER.id);
      expect(mine.at(-1)).toMatchObject({ status: "CANCELLED" });
    } finally {
      target.createCheckout = real as never;
      resolvedUser = LEARNER;
    }
  });
});
