import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { HttpExceptionFilter } from "../src/common/filters/http-exception.filter";
import { EMAIL_PROVIDER, type EmailProvider } from "../src/messaging/email-provider";
import { PAYMENT_PROVIDER, PayosPaymentProvider, type PayosConfig } from "../src/payments/payment-provider";
import { sumRows } from "../src/payments/payments.rules";
import { signPayos, payosSignatureString } from "../src/payments/payos.rules";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaService } from "../src/prisma/prisma.service";

// PREM-01 — the money path of Premium against a real Postgres. AppModule is imported inside beforeAll (after
// DATABASE_URL is set), because ConfigModule validates the environment when the module is first imported.

const DAY = 86_400_000;

// --- the money path, against Postgres ---------------------------------------------------

const PAYOS: PayosConfig = { clientId: "test-client-id", apiKey: "test-payos-api-key-0123456789", checksumKey: "test-payos-checksum-key-abcdef0123456789", apiBase: "https://api-merchant.payos.test" };

const webhookData = (over: Record<string, unknown> = {}) => ({
  orderCode: 1_234_567_890_123,
  amount: 10_000,
  description: "IW0000123",
  accountNumber: "12345678",
  reference: "TF230204212323",
  transactionDateTime: "2026-12-11 11:08:33",
  currency: "VND",
  paymentLinkId: "124c33293c43417ab7879e14c8d9eb18",
  code: "00",
  desc: "Thành công",
  counterAccountBankId: "",
  counterAccountBankName: "",
  counterAccountName: "",
  counterAccountNumber: "",
  virtualAccountName: "",
  virtualAccountNumber: "",
  ...over,
});

const signed = (data: Record<string, unknown>, key = PAYOS.checksumKey) => JSON.stringify({ code: "00", desc: "success", success: true, data, signature: signPayos(key, payosSignatureString(data)) });

/**
 * Real Postgres, a stubbed payOS (nothing leaves the machine). Only against a migrated LOCAL test database:
 *   TEST_DATABASE_URL=postgresql://… npx vitest run test/premium.e2e-spec.ts
 */
const DATABASE_URL = process.env.TEST_DATABASE_URL;
const testSchema = (DATABASE_URL ? new URL(DATABASE_URL).searchParams.get("schema") : null) ?? "public";

describe.skipIf(!DATABASE_URL)("paying for Premium through payOS (PREM-01, real database)", () => {
  const email: EmailProvider = { send: async () => undefined };
  const cancelled: string[] = [];
  const fetchImpl = async (url: string, init: { body: string }) => {
    const body = JSON.parse(init.body) as Record<string, unknown>;
    if (url.endsWith("/cancel")) {
      cancelled.push(url.split("/").slice(-2)[0]);
      return { status: 200, json: async () => ({ code: "00", desc: "success", data: {} }) };
    }
    return { status: 200, json: async () => ({ code: "00", desc: "success", data: { checkoutUrl: `https://pay.payos.vn/web/${body.orderCode}`, paymentLinkId: `link-${body.orderCode}`, status: "PENDING" }, signature: "x" }) };
  };
  const payos = new PayosPaymentProvider(PAYOS, fetchImpl);
  let app: INestApplication;
  let prisma: PrismaService;
  let client: PrismaClient;
  let paymentsService: import("../src/payments/payments.service").PaymentsService;
  const original = { DATABASE_URL: process.env.DATABASE_URL, AUTH_EMAIL_VERIFICATION: process.env.AUTH_EMAIL_VERIFICATION };
  const http = () => request(app.getHttpServer());
  const stamp = Date.now();
  const who = ["a", "b", "c", "d", "e", "f", "g", "teacher", "admin"] as const;
  type Who = (typeof who)[number];
  const emails = Object.fromEntries(who.map((key) => [key, `pm-${key}-${stamp}@example.test`])) as Record<Who, string>;
  const cookies = {} as Record<Who, string>;
  const ids = {} as Record<Who, string>;
  const eventIds: string[] = [];
  let sequence = 0;

  const as = (user: Who) => ({
    get: (path: string) => http().get(path).set("Cookie", cookies[user]),
    post: (path: string) => http().post(path).set("Cookie", cookies[user]).set("Origin", "http://localhost:3000"),
  });
  const hook = (body: string) => http().post("/api/v1/payments/webhook/payos").set("Content-Type", "application/json").send(body);
  const pay = (orderCode: string, over: Record<string, unknown> = {}) => {
    sequence += 1;
    const paymentLinkId = `pm-${stamp}-${sequence}`;
    const data = webhookData({ orderCode: Number(orderCode), paymentLinkId, ...over });
    eventIds.push(`payos:${paymentLinkId}:${String(data.reference)}`);
    return hook(signed(data));
  };
  const checkout = async (user: Who) => {
    const response = await as(user).post("/api/v1/premium/checkout").send({}).expect(201);
    const order = await prisma.order.findFirstOrThrow({ where: { learnerId: ids[user], product: "PREMIUM" }, orderBy: { createdAt: "desc" } });
    return { response, order, code: order.providerReference as string };
  };
  const ledgerOf = (orderId: string) => prisma.ledgerEntry.findMany({ where: { orderId }, orderBy: { createdAt: "asc" } });
  const grantsOf = (user: Who) => prisma.premiumGrant.findMany({ where: { userId: ids[user] }, orderBy: { endsAt: "asc" } });
  const planOf = async (user: Who) => (await as(user).get("/api/v1/premium/me").expect(200)).body as { tier: string; premiumUntil: string | null };
  const settle = async () => new Promise((resolve) => setTimeout(resolve, 50));

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.AUTH_EMAIL_VERIFICATION = "optional";
    const { PaymentsService } = await import("../src/payments/payments.service");
    const { AppModule } = await import("../src/app.module");
    // TEST_SCHEMA (optional): run inside a scratch schema of the local test database instead of "public".
    const url = new URL(DATABASE_URL as string);
    const schema = url.searchParams.get("schema");
    url.searchParams.delete("schema");
    client = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.toString() }, schema ? { schema } : undefined) });
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EMAIL_PROVIDER).useValue(email).overrideProvider(PAYMENT_PROVIDER).useValue(payos).overrideProvider(PrismaService).useValue(client).compile();
    app = moduleRef.createNestApplication({ rawBody: true });
    app.setGlobalPrefix("/api/v1");
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
    prisma = app.get(PrismaService);
    paymentsService = app.get(PaymentsService);
    for (const key of who) {
      const response = await http().post("/api/v1/auth/register").send({ email: emails[key], password: `premium-test-password-${key}`, acceptTerms: true }).expect(201);
      cookies[key] = String(response.headers["set-cookie"]).split(";")[0];
      ids[key] = response.body.id;
    }
    await prisma.user.update({ where: { id: ids.admin }, data: { role: "ADMIN" } });
    await prisma.user.update({ where: { id: ids.teacher }, data: { role: "TEACHER" } });
  }, 60_000);

  afterAll(async () => {
    if (prisma) {
      const users = (await prisma.user.findMany({ where: { email: { in: Object.values(emails) } }, select: { id: true } })).map((user) => user.id);
      const orders = await prisma.order.findMany({ where: { OR: [{ learnerId: { in: users } }, { id: { in: createdOrderIds } }] }, select: { id: true } });
      const orderIds = orders.map((order) => order.id);
      await prisma.premiumGrant.deleteMany({ where: { OR: [{ userId: { in: users } }, { orderId: { in: orderIds } }] } });
      if (orderIds.length) {
        // The trigger is switched off on the schema this run uses (explicitly qualified: a raw statement does not follow the adapter's schema).
        const table = `"${testSchema}"."LedgerEntry"`;
        await prisma.$executeRawUnsafe(`ALTER TABLE ${table} DISABLE TRIGGER "LedgerEntry_append_only"`);
        try {
          await prisma.ledgerEntry.deleteMany({ where: { orderId: { in: orderIds } } });
        } finally {
          await prisma.$executeRawUnsafe(`ALTER TABLE ${table} ENABLE TRIGGER "LedgerEntry_append_only"`);
        }
      }
      await prisma.paymentEvent.deleteMany({ where: { OR: [{ orderId: { in: orderIds } }, { provider: "payos", eventId: { in: eventIds } }] } });
      if (orderIds.length) await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
      await prisma.notification.deleteMany({ where: { userId: { in: users } } });
      await prisma.user.deleteMany({ where: { email: { in: Object.values(emails) } } });
    }
    await app?.close();
    await client?.$disconnect();
    process.env.DATABASE_URL = original.DATABASE_URL;
    if (original.AUTH_EMAIL_VERIFICATION === undefined) delete process.env.AUTH_EMAIL_VERIFICATION;
    else process.env.AUTH_EMAIL_VERIFICATION = original.AUTH_EMAIL_VERIFICATION;
  });

  const createdOrderIds: string[] = [];

  it("sells Premium through a payOS link of the constant price and period", async () => {
    const { response, order } = await checkout("a");
    expect(response.body).toMatchObject({ amountVnd: 10_000, days: 30, redirectUrl: expect.stringMatching(/^https:\/\/pay\.payos\.vn\/web\//) });
    expect(order).toMatchObject({ product: "PREMIUM", premiumDays: 30, amountVnd: 10_000, commissionVnd: 10_000, tutorEarningVnd: 0, bookingId: null, tutorProfileId: null, status: "PENDING", provider: "payos", testMode: false });
    expect(await planOf("a")).toMatchObject({ tier: "FREE" });
    // The database refuses a Premium order that has a tutor earning (shape check).
    await expect(prisma.order.create({ data: { learnerId: ids.a, product: "PREMIUM", premiumDays: 30, amountVnd: 10_000, commissionBps: 10_000, commissionVnd: 5_000, tutorEarningVnd: 5_000, provider: "payos", expiresAt: new Date() } })).rejects.toBeTruthy();
    await expect(prisma.order.create({ data: { learnerId: ids.a, product: "TUTOR_LESSON", premiumDays: 30, amountVnd: 10_000, commissionBps: 2000, commissionVnd: 2000, tutorEarningVnd: 8000, provider: "payos", expiresAt: new Date() } })).rejects.toBeTruthy();
  });

  it("rejects an unsigned or wrongly signed webhook and ignores payOS's sample, granting nothing", async () => {
    const { code, order } = await checkout("b");
    await hook(signed(webhookData({ orderCode: Number(code), paymentLinkId: `bad-${stamp}` }), "wrong-key")).expect(401);
    await hook(JSON.stringify({ success: true, data: webhookData({ orderCode: Number(code) }) })).expect(401);
    const events = await prisma.paymentEvent.count({ where: { provider: "payos" } });
    await hook(signed(webhookData({ orderCode: 123, amount: 3000, description: "VQRIO123", paymentLinkId: `sample-${stamp}` }))).expect(200);
    expect(await prisma.paymentEvent.count({ where: { provider: "payos" } })).toBe(events);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("PENDING");
    expect(await grantsOf("b")).toHaveLength(0);
  });

  it("does not grant for a wrong amount; the money is kept for an admin", async () => {
    const { code, order } = await checkout("b");
    await pay(code, { amount: 9_999 }).expect(200);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("PENDING");
    expect(await grantsOf("b")).toHaveLength(0);
    expect((await prisma.paymentEvent.findMany({ where: { orderId: order.id } })).map((event) => [event.unappliedReason, event.amountVnd])).toEqual([["AMOUNT_MISMATCH", 9_999]]);
    expect(await planOf("b")).toMatchObject({ tier: "FREE" });
  });

  it("grants exactly 30 days and two ledger rows for a paid PENDING order, and a replay changes nothing", async () => {
    const { code, order } = await checkout("a");
    const paymentLinkId = `pm-${stamp}-replay`;
    const body = signed(webhookData({ orderCode: Number(code), paymentLinkId }));
    eventIds.push(`payos:${paymentLinkId}:${webhookData().reference}`);
    const before = Date.now();
    expect((await hook(body).expect(200)).body).toEqual({ success: true });
    expect((await hook(body).expect(200)).body).toEqual({ success: true });

    const grants = await grantsOf("a");
    expect(grants).toHaveLength(1);
    expect(grants[0].orderId).toBe(order.id);
    expect(grants[0].days).toBe(30);
    expect(grants[0].endsAt.getTime() - grants[0].startsAt.getTime()).toBe(30 * DAY);
    expect(Math.abs(grants[0].startsAt.getTime() - before)).toBeLessThan(60_000);
    expect(await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).toMatchObject({ status: "PAID", manualRefundDueAt: null, refundPendingAt: null });
    const rows = await ledgerOf(order.id);
    expect(rows.map((row) => [row.account, row.type, row.amountVnd])).toEqual([
      ["LEARNER", "CHARGE", -10_000],
      ["PLATFORM", "COMMISSION", 10_000],
    ]);
    expect(sumRows(rows)).toBe(0);
    expect(await prisma.paymentEvent.count({ where: { orderId: order.id, type: "PAID" } })).toBe(1);
    const plan = await planOf("a");
    expect(plan.tier).toBe("PREMIUM");
    expect(new Date(plan.premiumUntil as string).getTime()).toBe(grants[0].endsAt.getTime());
    await settle();
    const notice = await prisma.notification.findFirst({ where: { userId: ids.a, kind: "premium.activated" } });
    expect(notice?.payload).toMatchObject({ days: 30, amountVnd: 10_000 });
  });

  it("keeps a second real payment on a settled order for an admin and grants nothing more", async () => {
    const order = await prisma.order.findFirstOrThrow({ where: { learnerId: ids.a, product: "PREMIUM", status: "PAID" } });
    await pay(order.providerReference as string, { reference: "TF-SECOND-PAYMENT" }).expect(200);
    expect(await grantsOf("a")).toHaveLength(1);
    expect(await ledgerOf(order.id)).toHaveLength(2);
    expect((await prisma.paymentEvent.findMany({ where: { orderId: order.id, unappliedReason: { not: null } } })).map((event) => event.unappliedReason)).toEqual(["ALREADY_SETTLED"]);
  });

  it("buying while Premium runs extends from the current expiry", async () => {
    const [first] = await grantsOf("a");
    const { code } = await checkout("a");
    await pay(code).expect(200);
    const grants = await grantsOf("a");
    expect(grants).toHaveLength(2);
    expect(grants[1].startsAt.getTime()).toBe(first.endsAt.getTime());
    expect(grants[1].endsAt.getTime()).toBe(first.endsAt.getTime() + 30 * DAY);
    expect(new Date((await planOf("a")).premiumUntil as string).getTime()).toBe(grants[1].endsAt.getTime());
  });

  it("does NOT grant for money that reaches an order whose link already EXPIRED; it is flagged for a manual refund", async () => {
    const { code, order } = await checkout("c");
    await prisma.order.update({ where: { id: order.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await paymentsService.sweep();
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("EXPIRED");
    await settle();
    expect(cancelled).toContain(code);

    await pay(code).expect(200);
    expect(await grantsOf("c")).toHaveLength(0);
    expect(await planOf("c")).toMatchObject({ tier: "FREE" });
    expect(await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).toMatchObject({ status: "REFUNDED", manualRefundDueAt: expect.any(Date), manualRefundDoneAt: null });
    expect(sumRows(await ledgerOf(order.id))).toBe(0);
    await settle();
    const notice = await prisma.notification.findFirst({ where: { userId: ids.c, kind: "payment.refunded" } });
    expect(notice?.payload).toMatchObject({ product: "PREMIUM", manual: true });
    // The admin sees it in the to-refund list, as a Premium order.
    const overview = (await as("admin").get("/api/v1/admin/payments").expect(200)).body;
    expect(overview.orders.find((row: { id: string }) => row.id === order.id)).toMatchObject({ product: "PREMIUM", status: "REFUNDED" });
  });

  it("does NOT grant for a superseded (CANCELLED) link, but grants for the newest PENDING one", async () => {
    const older = await checkout("d");
    const newer = await checkout("d");
    expect((await prisma.order.findUniqueOrThrow({ where: { id: older.order.id } })).status).toBe("CANCELLED");
    await settle();
    expect(cancelled).toContain(older.code);

    await pay(older.code).expect(200);
    expect(await grantsOf("d")).toHaveLength(0);
    expect(await prisma.order.findUniqueOrThrow({ where: { id: older.order.id } })).toMatchObject({ status: "REFUNDED", manualRefundDueAt: expect.any(Date) });

    await pay(newer.code).expect(200);
    const grants = await grantsOf("d");
    expect(grants).toHaveLength(1);
    expect(grants[0].orderId).toBe(newer.order.id);
  });

  it("gives two payments that commit at the same time consecutive, non-overlapping periods", async () => {
    // Two unpaid links at once cannot be opened through the API (a new link cancels the old one), so the second is created directly.
    const one = await checkout("e");
    const two = await prisma.order.create({
      data: { learnerId: ids.e, product: "PREMIUM", premiumDays: 30, amountVnd: 10_000, commissionBps: 10_000, commissionVnd: 10_000, tutorEarningVnd: 0, provider: "payos", providerReference: String(ORDER_CODE_BASE + (stamp % 1_000_000)), expiresAt: new Date(Date.now() + 3_600_000) },
    });
    createdOrderIds.push(two.id);
    await Promise.all([pay(one.code), pay(two.providerReference as string)]);
    const grants = await grantsOf("e");
    expect(grants).toHaveLength(2);
    expect(grants[1].startsAt.getTime()).toBe(grants[0].endsAt.getTime());
    expect(grants[1].endsAt.getTime() - grants[0].startsAt.getTime()).toBe(60 * DAY);
    expect(new Set(grants.map((grant) => grant.orderId)).size).toBe(2);
  });

  it("keeps the money for an admin when the learner no longer exists (NO_LEARNER), granting nothing", async () => {
    const { code, order } = await checkout("f");
    await prisma.user.delete({ where: { id: ids.f } });
    await pay(code).expect(200);
    const after = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(after).toMatchObject({ status: "PENDING", learnerId: null });
    expect((await prisma.paymentEvent.findMany({ where: { orderId: order.id } })).map((event) => event.unappliedReason)).toEqual(["NO_LEARNER"]);
    expect(await prisma.premiumGrant.count({ where: { orderId: order.id } })).toBe(0);
    createdOrderIds.push(order.id);
  });

  it("expires an unpaid Premium link in the sweep and stops its payment page", async () => {
    const { code, order } = await checkout("g");
    await prisma.order.update({ where: { id: order.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await paymentsService.sweep();
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("EXPIRED");
    await settle();
    expect(cancelled).toContain(code);
    expect(await planOf("g")).toMatchObject({ tier: "FREE" });
  });

  it("acknowledges a payOS webhook that is not a successful payment and changes nothing", async () => {
    const { code, order } = await checkout("g");
    await pay(code, { code: "01", desc: "Thất bại" }).expect(200);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("PENDING");
    expect(await grantsOf("g")).toHaveLength(0);
    expect(await ledgerOf(order.id)).toHaveLength(0);
  });

  it("does not sell Premium to a TEACHER, and a teacher's plan is STAFF", async () => {
    const refused = await as("teacher").post("/api/v1/premium/checkout").send({});
    expect(refused.status).toBe(409);
    expect(refused.body.error).toMatchObject({ code: "PREMIUM_INCLUDED" });
    expect(await planOf("teacher")).toMatchObject({ tier: "STAFF" });
    expect(await prisma.order.count({ where: { learnerId: ids.teacher } })).toBe(0);
  });

  it("refuses a renewal that would run more than a year ahead", async () => {
    // A learner whose Premium already runs 340 days: another 30 would be 370.
    const far = await prisma.order.create({
      data: { learnerId: ids.b, product: "PREMIUM", premiumDays: 30, amountVnd: 10_000, commissionBps: 10_000, commissionVnd: 10_000, tutorEarningVnd: 0, provider: "payos", status: "PAID", paidAt: new Date(), expiresAt: new Date() },
    });
    createdOrderIds.push(far.id);
    await prisma.premiumGrant.create({ data: { userId: ids.b, orderId: far.id, days: 30, startsAt: new Date(), endsAt: new Date(Date.now() + 340 * DAY) } });
    const refused = await as("b").post("/api/v1/premium/checkout").send({});
    expect(refused.status).toBe(409);
    expect(refused.body.error).toMatchObject({ code: "PREMIUM_MAX_AHEAD" });
  });

  it("grants at most once per order even when the grant is attempted twice (unique order)", async () => {
    const order = await prisma.order.findFirstOrThrow({ where: { learnerId: ids.a, product: "PREMIUM", status: "PAID" } });
    await expect(prisma.premiumGrant.create({ data: { userId: ids.a, orderId: order.id, days: 30, startsAt: new Date(), endsAt: new Date(Date.now() + DAY) } })).rejects.toBeTruthy();
    await expect(prisma.premiumGrant.create({ data: { userId: ids.a, orderId: order.id, days: 0, startsAt: new Date(), endsAt: new Date(Date.now() + DAY) } })).rejects.toBeTruthy();
  });
});

const ORDER_CODE_BASE = 700_000_000_000_000;
