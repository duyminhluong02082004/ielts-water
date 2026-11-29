import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { HttpExceptionFilter } from "../src/common/filters/http-exception.filter";
import { EMAIL_PROVIDER, type EmailProvider } from "../src/messaging/email-provider";
import { createPaymentProvider, InvalidSignatureError, PAYMENT_PROVIDER, SepayPaymentProvider, UnavailablePaymentProvider, sepayConfigFromEnv, type SepayConfig } from "../src/payments/payment-provider";
import { paymentRows, splitAmount } from "../src/payments/payments.rules";
import { buildQrUrl, extractTransferCodes, generateTransferCode, parseSepayPayload } from "../src/payments/sepay.rules";

const CONFIG: SepayConfig = { apiKey: "test-sepay-api-key-0123456789", bankCode: "MBBank", accountNumber: "0123456789", accountName: "NGUYEN VAN A", transferPrefix: "IW" };
const AUTH = { authorization: `Apikey ${CONFIG.apiKey}` };
const ENV = { SEPAY_API_KEY: CONFIG.apiKey, SEPAY_BANK_CODE: "MBBank", SEPAY_BANK_ACCOUNT: "0123 4567 89", SEPAY_ACCOUNT_NAME: "NGUYEN VAN A" };

/** What SePay posts (developer.sepay.vn, "Integrate webhook"), with only the fields that vary. */
const payload = (over: Record<string, unknown> = {}) =>
  JSON.stringify({
    id: 92704,
    gateway: "MBBank",
    transactionDate: "2026-11-29 11:08:33",
    accountNumber: "0123456789",
    subAccount: "",
    code: null,
    content: "NGUYEN VAN B chuyen tien",
    transferType: "in",
    description: "",
    transferAmount: 350_000,
    accumulated: 1_000_000,
    referenceCode: "FT26000000001",
    ...over,
  });

describe("SePay transfer code and payload (PAY-03)", () => {
  it("makes codes that survive a bank: uppercase letters and digits, prefix first, unique", () => {
    const codes = new Set(Array.from({ length: 500 }, () => generateTransferCode("IW")));
    expect(codes.size).toBe(500);
    for (const code of codes) expect(code).toMatch(/^IW[2-9A-HJ-NP-Z]{10}$/);
  });

  it("finds the code however the bank formats the memo", () => {
    const code = "IWAB23CD45EF";
    for (const memo of [
      code,
      code.toLowerCase(),
      `NGUYEN VAN B chuyen tien ${code}`,
      `MBVCB.123456789.${code}.CT tu 0123456789 NGUYEN VAN B toi NGUYEN VAN A`,
      "IW AB23 CD45EF",
      "iw-ab23-cd45ef thanh toan",
      `FT26333${code}-Ma giao dich`,
      "thanh toan iw ab23cd45ef cam on",
    ]) {
      expect(extractTransferCodes("IW", memo), memo).toContain(code);
    }
    // SePay's own extraction, when the memo itself is mangled.
    expect(extractTransferCodes("IW", "chuyen tien", code)).toEqual([code]);
    expect(extractTransferCodes("IW", "chuyen tien nhe", null, undefined)).toEqual([]);
    expect(extractTransferCodes("IW", "IWAB23")).toEqual([]);
  });

  it("keeps look-alike windows, so a stray 'IW' in a name cannot hide the real code", () => {
    const found = extractTransferCodes("IW", "NGUYEN TIWI IWAB23CD45EF");
    expect(found).toContain("IWAB23CD45EF");
  });

  it("builds the VietQR URL exactly as SePay documents it", () => {
    const url = new URL(buildQrUrl({ accountNumber: "0123456789", bankCode: "MBBank", amountVnd: 350_000, transferContent: "IWAB23CD45EF" }));
    expect(`${url.origin}${url.pathname}`).toBe("https://vietqr.app/img");
    expect(Object.fromEntries(url.searchParams)).toEqual({ acc: "0123456789", bank: "MBBank", amount: "350000", des: "IWAB23CD45EF" });
  });

  it("reads a transaction, and refuses what is not one", () => {
    expect(parseSepayPayload(JSON.parse(payload()))).toMatchObject({ id: "92704", incoming: true, amountVnd: 350_000 });
    expect(parseSepayPayload(JSON.parse(payload({ transferType: "out" })))?.incoming).toBe(false);
    // A numeric-string id is the same id; only a true test send (0) is not a transaction.
    expect(parseSepayPayload(JSON.parse(payload({ id: "7" })))?.id).toBe("7");
    expect(parseSepayPayload(JSON.parse(payload({ id: "0" })))).toBeNull();
    expect(parseSepayPayload(JSON.parse(payload({ transferAmount: "350000" })))?.amountVnd).toBe(350_000);
    expect(parseSepayPayload(JSON.parse(payload({ transferAmount: "350000.00" })))?.amountVnd).toBe(350_000);
    for (const bad of [null, "x", {}, JSON.parse(payload({ id: 0 })), JSON.parse(payload({ transferAmount: -5 })), JSON.parse(payload({ transferAmount: 1.5 })), JSON.parse(payload({ transferAmount: "12abc" })), JSON.parse(payload({ transferAmount: "1.5" })), JSON.parse(payload({ transferType: "?" }))]) {
      expect(parseSepayPayload(bad)).toBeNull();
    }
  });
});

describe("SePay provider (PAY-03)", () => {
  const provider = new SepayPaymentProvider(CONFIG);

  it("accepts only the documented 'Authorization: Apikey KEY' header", () => {
    expect(provider.verifyWebhook(AUTH, payload({ content: "IWAB23CD45EF" }))).toMatchObject({ eventId: "92704", reference: "IWAB23CD45EF", type: "PAID", amountVnd: 350_000 });
    for (const headers of [{}, { authorization: "" }, { authorization: "Apikey " }, { authorization: "Apikey wrong-key-wrong-key-0123" }, { authorization: `Bearer ${CONFIG.apiKey}` }, { authorization: CONFIG.apiKey }, { authorization: `Apikey ${CONFIG.apiKey}x` }]) {
      expect(() => provider.verifyWebhook(headers, payload()), JSON.stringify(headers)).toThrow(InvalidSignatureError);
    }
  });

  it("acknowledges money going out and test sends without applying them", () => {
    expect(provider.verifyWebhook(AUTH, payload({ transferType: "out", content: "IWAB23CD45EF" }))).toBeNull();
    expect(provider.verifyWebhook(AUTH, payload({ id: 0, content: "IWAB23CD45EF" }))).toBeNull();
    // An unreadable body that has an id might be real money: kept, not dropped.
    expect(provider.verifyWebhook(AUTH, payload({ content: "IWAB23CD45EF", transferAmount: "lots" }))).toMatchObject({ eventId: "92704", type: "UNREADABLE" });
    expect(provider.verifyWebhook(AUTH, payload({ content: "IWAB23CD45EF", transferAmount: "350000" }))).toMatchObject({ type: "PAID", amountVnd: 350_000 });
    expect(provider.verifyWebhook(AUTH, payload({ transferType: "out", transferAmount: "x" }))).toBeNull();
  });

  it("gives instructions with the QR, and never reveals the key", async () => {
    const checkout = await provider.createCheckout({ orderId: "o", amountVnd: 350_000 });
    expect(checkout.redirectUrl).toBeNull();
    expect(checkout.instruction).toMatchObject({ kind: "BANK_TRANSFER", amountVnd: 350_000, bankCode: "MBBank", accountNumber: "0123456789", accountName: "NGUYEN VAN A", transferContent: checkout.reference });
    expect(JSON.stringify(checkout)).not.toContain(CONFIG.apiKey);
    expect(provider.instructionFor(checkout.reference, 350_000)).toEqual(checkout.instruction);
  });

  it("checks its variables at start-up, names every problem and prints no value", () => {
    expect(() => createPaymentProvider({ PAYMENT_PROVIDER: "sepay" })).toThrow(/SEPAY_API_KEY.*SEPAY_BANK_CODE.*SEPAY_BANK_ACCOUNT.*SEPAY_ACCOUNT_NAME/);
    expect(() => createPaymentProvider({ ...ENV, PAYMENT_PROVIDER: "sepay", SEPAY_API_KEY: "short-secret" })).toThrow(/SEPAY_API_KEY/);
    try {
      createPaymentProvider({ ...ENV, PAYMENT_PROVIDER: "sepay", SEPAY_API_KEY: "short-secret" });
    } catch (error) {
      expect(String(error)).not.toContain("short-secret");
    }
    expect(() => createPaymentProvider({ ...ENV, PAYMENT_PROVIDER: "sepay", SEPAY_TRANSFER_PREFIX: "I W!" })).toThrow(/SEPAY_TRANSFER_PREFIX/);
    expect(sepayConfigFromEnv({ ...ENV, SEPAY_TRANSFER_PREFIX: "ab" })).toMatchObject({ transferPrefix: "AB", accountNumber: "0123456789" });
  });

  it("is allowed in production (real money) while the mock still is not", () => {
    const production = createPaymentProvider({ ...ENV, NODE_ENV: "production", PAYMENT_PROVIDER: "sepay" });
    expect(production).toMatchObject({ name: "sepay", available: true, isTestMode: false, manualRefund: true });
    expect(() => createPaymentProvider({ NODE_ENV: "production", PAYMENT_PROVIDER: "mock" })).toThrow(/cannot run in production/);
    expect(() => createPaymentProvider({ PAYMENT_PROVIDER: "paypal" })).toThrow(/sepay/);
  });
});

/**
 * A fake SePay against the real database: booking, bank-transfer webhooks,
 * duplicates, wrong amounts, late money and the manual refund marker. No call
 * leaves the machine.
 *   TEST_DATABASE_URL=postgresql://… npx vitest run test/sepay.e2e-spec.ts
 */
const DATABASE_URL = process.env.TEST_DATABASE_URL;

describe.skipIf(!DATABASE_URL)("paying by bank transfer through SePay (PAY-03, real database)", () => {
  const email: EmailProvider = { send: async () => undefined };
  const sepay = new SepayPaymentProvider(CONFIG);
  let app: INestApplication;
  let prisma: import("../src/prisma/prisma.service").PrismaService;
  let paymentsService: import("../src/payments/payments.service").PaymentsService;
  const original = { DATABASE_URL: process.env.DATABASE_URL, AUTH_EMAIL_VERIFICATION: process.env.AUTH_EMAIL_VERIFICATION };
  const http = () => request(app.getHttpServer());
  const stamp = Date.now();
  const emails = { tutor: `sp-t-${stamp}@example.test`, a: `sp-a-${stamp}@example.test`, admin: `sp-m-${stamp}@example.test` };
  const cookies: Record<keyof typeof emails, string> = { tutor: "", a: "", admin: "" };
  const ids: Record<keyof typeof emails, string> = { tutor: "", a: "", admin: "" };
  let profileId = "";
  let slots: { startsAt: string }[] = [];
  const firstTransactionId = 880_000_000 + (stamp % 1_000_000) * 10;
  let transactionId = firstTransactionId;

  const as = (who: keyof typeof emails) => ({
    get: (path: string) => http().get(path).set("Cookie", cookies[who]),
    post: (path: string) => http().post(path).set("Cookie", cookies[who]).set("Origin", "http://localhost:3000"),
    put: (path: string) => http().put(path).set("Cookie", cookies[who]).set("Origin", "http://localhost:3000"),
  });
  const book = (startsAt: string) => as("a").post(`/api/v1/tutors/${profileId}/bookings`).send({ startsAt });
  const transfer = (over: Record<string, unknown>, headers: Record<string, string> = AUTH) =>
    http().post("/api/v1/payments/webhook/sepay").set(headers).set("Content-Type", "application/json").send(payload({ id: ++transactionId, ...over }));
  const ledgerOf = (orderId: string) => prisma.ledgerEntry.findMany({ where: { orderId }, orderBy: { createdAt: "asc" } });

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.AUTH_EMAIL_VERIFICATION = "optional";
    const { AppModule } = await import("../src/app.module");
    const { PrismaService } = await import("../src/prisma/prisma.service");
    const { PaymentsService } = await import("../src/payments/payments.service");
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EMAIL_PROVIDER).useValue(email).overrideProvider(PAYMENT_PROVIDER).useValue(sepay).compile();
    app = moduleRef.createNestApplication({ rawBody: true });
    app.setGlobalPrefix("/api/v1");
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
    prisma = app.get(PrismaService);
    paymentsService = app.get(PaymentsService);
    for (const key of Object.keys(emails) as (keyof typeof emails)[]) {
      const response = await http().post("/api/v1/auth/register").send({ email: emails[key], password: `sepay-test-password-${key}` }).expect(201);
      cookies[key] = String(response.headers["set-cookie"]).split(";")[0];
      ids[key] = response.body.id;
    }
    await prisma.user.update({ where: { id: ids.admin }, data: { role: "ADMIN" } });
    await prisma.user.update({ where: { id: ids.tutor }, data: { avatarKey: `avatars/${ids.tutor}/test.png`, avatarUpdatedAt: new Date() } });
    const profile = await prisma.tutorProfile.create({ data: { userId: ids.tutor, status: "APPROVED", headline: "Writing coach", hourlyRateVnd: 350_000, identityStatus: "VERIFIED", identityTestData: true } });
    profileId = profile.id;
    const everyDay = Array.from({ length: 7 }, (_, weekday) => [0, 360, 720, 1080, 1260].map((startMinute) => ({ weekday, startMinute, durationMinutes: 60 }))).flat();
    await as("tutor").put("/api/v1/tutors/me/availability").send({ slots: everyDay }).expect(200);
    slots = (await http().get(`/api/v1/tutors/${profileId}/slots`).expect(200)).body.slots;
  }, 60_000);

  afterAll(async () => {
    if (prisma) {
      const orderIds = (await prisma.order.findMany({ where: { tutorProfileId: profileId }, select: { id: true } })).map((order) => order.id);
      if (orderIds.length) {
        await prisma.$executeRawUnsafe(`ALTER TABLE "LedgerEntry" DISABLE TRIGGER "LedgerEntry_append_only"`);
        await prisma.ledgerEntry.deleteMany({ where: { orderId: { in: orderIds } } });
        await prisma.$executeRawUnsafe(`ALTER TABLE "LedgerEntry" ENABLE TRIGGER "LedgerEntry_append_only"`);
      }
      // Events whose transfer matched no order have nothing to follow: they carry this run's transaction ids.
      const used = Array.from({ length: transactionId - firstTransactionId }, (_, index) => String(firstTransactionId + index + 1));
      await prisma.paymentEvent.deleteMany({ where: { OR: [{ orderId: { in: orderIds } }, { provider: "sepay", eventId: { in: used } }] } });
      if (orderIds.length) await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
      await prisma.notification.deleteMany({ where: { userId: ids.admin } });
      await prisma.user.deleteMany({ where: { email: { in: Object.values(emails) } } });
    }
    await app?.close();
    process.env.DATABASE_URL = original.DATABASE_URL;
    if (original.AUTH_EMAIL_VERIFICATION === undefined) delete process.env.AUTH_EMAIL_VERIFICATION;
    else process.env.AUTH_EMAIL_VERIFICATION = original.AUTH_EMAIL_VERIFICATION;
  });

  it("answers a booking with payment instructions instead of a redirect, and shows them again later", async () => {
    expect((await http().get(`/api/v1/tutors/${profileId}/slots`).expect(200)).body).toMatchObject({ paymentsAvailable: true, testMode: false, paymentProvider: "sepay" });
    const held = await book(slots[3].startsAt).expect(201);
    expect(held.body).toMatchObject({ amountVnd: 350_000, redirectUrl: null, paymentProvider: "sepay", testMode: false, holdMinutes: 15 });
    expect(held.body.instruction).toMatchObject({ kind: "BANK_TRANSFER", amountVnd: 350_000, bankCode: "MBBank", accountNumber: "0123456789", accountName: "NGUYEN VAN A", transferContent: expect.stringMatching(/^IW[2-9A-HJ-NP-Z]{10}$/) });
    expect(new URL(held.body.instruction.qrUrl).searchParams.get("des")).toBe(held.body.instruction.transferContent);
    expect(new Date(held.body.instruction.expiresAt).getTime()).toBeGreaterThan(Date.now());
    expect(JSON.stringify(held.body)).not.toContain(CONFIG.apiKey);

    const order = await prisma.order.findUniqueOrThrow({ where: { id: held.body.orderId } });
    expect(order).toMatchObject({ provider: "sepay", testMode: false, providerReference: held.body.instruction.transferContent });
    const mine = (await as("a").get("/api/v1/bookings/mine").expect(200)).body.find((row: { id: string }) => row.id === held.body.bookingId);
    expect(mine).toMatchObject({ status: "PENDING_PAYMENT", paymentInstruction: { transferContent: held.body.instruction.transferContent, amountVnd: 350_000 } });
    // The mock's test page is not available when real money is on.
    await as("a").post("/api/v1/payments/test/complete").send({ reference: order.providerReference, outcome: "PAID" }).expect(403);
  });

  it("confirms on a transfer once, however the bank wrote the memo", async () => {
    const held = await book(slots[4].startsAt).expect(201);
    const code: string = held.body.instruction.transferContent;
    const spaced = `${code.slice(0, 4)} ${code.slice(4, 8)} ${code.slice(8)}`.toLowerCase();

    // Credentials first.
    await transfer({ content: code }, {}).expect(401);
    await transfer({ content: code }, { authorization: "Apikey nope-nope-nope-nope" }).expect(401);
    // Not incoming, wrong amount, a code that is nobody's: acknowledged, nothing confirmed.
    expect((await transfer({ content: code, transferType: "out" }).expect(200)).body).toEqual({ success: true });
    expect((await transfer({ content: code, transferAmount: 349_999 }).expect(200)).body).toEqual({ success: true });
    expect((await transfer({ content: "IWZZZZZZZZZZ" }).expect(200)).body).toEqual({ success: true });
    expect((await transfer({ content: "no code at all" }).expect(200)).body).toEqual({ success: true });
    expect((await prisma.order.findUniqueOrThrow({ where: { id: held.body.orderId } })).status).toBe("PENDING");
    // The wrong-amount transfer is on record against the order, for an admin.
    expect((await prisma.paymentEvent.findMany({ where: { orderId: held.body.orderId } })).map((event) => [event.unappliedReason, event.amountVnd])).toEqual([["AMOUNT_MISMATCH", 349_999]]);

    const body = payload({ id: ++transactionId, content: `MBVCB.99887766.${spaced}.CT tu 0123456789 NGUYEN VAN B toi NGUYEN VAN A` });
    const send = () => http().post("/api/v1/payments/webhook/sepay").set(AUTH).set("Content-Type", "application/json").send(body);
    expect((await send().expect(200)).body).toEqual({ success: true });
    expect((await send().expect(200)).body).toEqual({ success: true });

    const booking = await prisma.booking.findUniqueOrThrow({ where: { id: held.body.bookingId }, include: { order: true } });
    expect(booking.status).toBe("CONFIRMED");
    expect(booking.order).toMatchObject({ status: "PAID", testMode: false, manualRefundDueAt: null });
    const rows = await ledgerOf(held.body.orderId);
    expect(rows.map((row) => [row.account, row.type, row.amountVnd])).toEqual([
      ["LEARNER", "CHARGE", -350_000],
      ["PLATFORM", "COMMISSION", 70_000],
      ["TUTOR", "TUTOR_EARNING", 280_000],
    ]);
    expect(rows.every((row) => !row.testMode)).toBe(true);
    expect(await prisma.paymentEvent.count({ where: { orderId: held.body.orderId, type: "PAID", eventId: String(transactionId) } })).toBe(1);
    const poll = (await as("a").get("/api/v1/bookings/mine").expect(200)).body.find((row: { id: string }) => row.id === held.body.bookingId);
    expect(poll).toMatchObject({ status: "CONFIRMED", paymentInstruction: null });

    const overview = (await as("admin").get("/api/v1/admin/payments").expect(200)).body;
    expect(overview.orders.find((order: { id: string }) => order.id === held.body.orderId)).toMatchObject({ provider: "sepay", transactionId: String(transactionId), manualRefundDueAt: null });
  });

  it("takes in money that arrives after the hold, and marks it for a manual refund", async () => {
    const held = await book(slots[6].startsAt).expect(201);
    // Only this order's hold runs out (a sweep into the future would expire other suites' holds in the shared database).
    await prisma.order.update({ where: { id: held.body.orderId }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await paymentsService.sweep();
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: held.body.bookingId } })).status).toBe("EXPIRED");

    expect((await transfer({ content: held.body.instruction.transferContent }).expect(200)).body).toEqual({ success: true });
    const order = await prisma.order.findUniqueOrThrow({ where: { id: held.body.orderId } });
    expect(order.status).toBe("REFUNDED");
    expect(order.manualRefundDueAt).not.toBeNull();
    expect(order.manualRefundDoneAt).toBeNull();
    const rows = await ledgerOf(held.body.orderId);
    expect(rows.map((row) => row.type)).toEqual(["CHARGE", "COMMISSION", "TUTOR_EARNING", "REFUND", "COMMISSION_REVERSAL", "EARNING_REVERSAL"]);
    expect(rows.reduce((sum, row) => sum + row.amountVnd, 0)).toBe(0);

    const learner = (await as("a").get("/api/v1/notifications").expect(200)).body.items[0];
    expect(learner.title).toBe("Khoản chuyển khoản sẽ được hoàn lại");
    const admin = (await as("admin").get("/api/v1/notifications").expect(200)).body.items[0];
    expect(admin).toMatchObject({ title: "Cần hoàn tiền thủ công", href: "/admin/payments" });

    // The admin sends the money back by hand, then records it (once).
    await as("a").post(`/api/v1/admin/payments/${held.body.orderId}/manual-refund-done`).send({}).expect(403);
    const done = await as("admin").post(`/api/v1/admin/payments/${held.body.orderId}/manual-refund-done`).send({}).expect(200);
    const again = await as("admin").post(`/api/v1/admin/payments/${held.body.orderId}/manual-refund-done`).send({}).expect(200);
    expect(again.body.manualRefundDoneAt).toBe(done.body.manualRefundDoneAt);
    const overview = (await as("admin").get("/api/v1/admin/payments").expect(200)).body;
    expect(overview.orders.find((row: { id: string }) => row.id === held.body.orderId)).toMatchObject({ status: "REFUNDED", manualRefundDueAt: expect.any(String), manualRefundDoneAt: done.body.manualRefundDoneAt });
  });

  it("marks a refunded cancellation for a manual refund too, and refuses an order that needs none", async () => {
    const far = slots.find((slot) => (new Date(slot.startsAt).getTime() - Date.now()) / 3_600_000 > 30 && slot !== slots[3] && slot !== slots[4] && slot !== slots[6]) as { startsAt: string };
    const held = await book(far.startsAt).expect(201);
    await transfer({ content: held.body.instruction.transferContent }).expect(200);
    expect((await as("a").post(`/api/v1/bookings/${held.body.bookingId}/cancel`).send({ reason: "Bận" }).expect(200)).body.refund).toBe("FULL");
    const order = await prisma.order.findUniqueOrThrow({ where: { id: held.body.orderId } });
    expect(order.status).toBe("REFUNDED");
    expect(order.manualRefundDueAt).not.toBeNull();
    expect((await ledgerOf(held.body.orderId)).reduce((sum, row) => sum + row.amountVnd, 0)).toBe(0);

    const paid = await prisma.order.findFirstOrThrow({ where: { tutorProfileId: profileId, status: "PAID" } });
    await as("admin").post(`/api/v1/admin/payments/${paid.id}/manual-refund-done`).send({}).expect(404);
  });

  // ---- reconciliation, atomicity and races (review round 1) ---------------------------------------------

  describe("money that cannot be applied, and races", () => {
    const spare = (index: number) => slots[slots.length - 1 - index];
    // Other suites sweep the shared database into the future (and expire every hold); a long hold keeps these orders pending
    // while they run. If a sweep got there between the booking and the extension, book again.
    const heldAt = async (index: number) => {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const body = (await book(spare(index).startsAt).expect(201)).body as { bookingId: string; orderId: string; instruction: { transferContent: string } };
        const extended = await prisma.order.updateMany({ where: { id: body.orderId, status: "PENDING" }, data: { expiresAt: new Date(Date.now() + 72 * 3_600_000) } });
        if (extended.count === 1) return body;
      }
      throw new Error("could not hold a slot");
    };

    const unappliedOf = async (orderId: string) => prisma.paymentEvent.findMany({ where: { orderId, unappliedReason: { not: null } }, orderBy: { receivedAt: "asc" } });
    const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    // Holds the order row's lock while the requests start one after the other, so they queue behind it in a known
    // order (Postgres grants a row lock first come, first served), then lets them all go: one outcome, every time.
    // Holds the order row's lock while the requests start, so they are in flight together and every one of them has to
    // wait for it; then lets them go. `during` runs inside the held transaction (it can do what a payment would have done).
    const whileLocked = async (orderId: string, starts: (() => Promise<unknown>)[], during?: (tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0]) => Promise<void>) => {
      const running: Promise<unknown>[] = [];
      await prisma.$transaction(
        async (tx) => {
          await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${orderId}::uuid FOR UPDATE`;
          for (const start of starts) running.push(start());
          // Long enough for each request to read its state and reach the lock; short enough for Prisma's 5 s transaction limit.
          await sleep(1500);
          await during?.(tx);
        },
        { timeout: 30_000 },
      );
      return Promise.all(running);
    };
    const expectReturnedByHand = async (held: { orderId: string; bookingId: string }) => {
      expect(await prisma.order.findUniqueOrThrow({ where: { id: held.orderId } })).toMatchObject({ status: "REFUNDED", manualRefundDueAt: expect.any(Date), refundPendingAt: null });
      expect((await prisma.booking.findUniqueOrThrow({ where: { id: held.bookingId } })).status).toBe("CANCELLED");
      const rows = await ledgerOf(held.orderId);
      expect(rows.map((row) => row.type).sort()).toEqual(["CHARGE", "COMMISSION", "COMMISSION_REVERSAL", "EARNING_REVERSAL", "REFUND", "TUTOR_EARNING"]);
      expect(rows.reduce((sum, row) => sum + row.amountVnd, 0)).toBe(0);
    };

    it("keeps a second transfer for an order that is already paid, and an admin resolves it once, audited", async () => {
      const held = await heldAt(1);
      const code = held.instruction.transferContent;
      await transfer({ content: code }).expect(200);
      const secondId = transactionId + 1;
      expect((await transfer({ content: `lan hai ${code}` }).expect(200)).body).toEqual({ success: true });
      // Never added to the ledger twice.
      expect(await ledgerOf(held.orderId)).toHaveLength(3);
      const items = await unappliedOf(held.orderId);
      expect(items.map((item) => [item.unappliedReason, item.eventId, item.amountVnd])).toEqual([["ALREADY_SETTLED", String(secondId), 350_000]]);

      const overview = (await as("admin").get("/api/v1/admin/payments").expect(200)).body;
      expect(overview.unapplied.find((item: { id: string }) => item.id === items[0].id)).toMatchObject({ reason: "ALREADY_SETTLED", amountVnd: 350_000, transactionId: String(secondId), memo: `lan hai ${code}`, resolvedAt: null, orderId: held.orderId });
      expect((await as("admin").get("/api/v1/notifications").expect(200)).body.items[0].title).toBe("Có khoản chuyển khoản cần xử lý");
      expect((await as("a").get("/api/v1/notifications").expect(200)).body.items[0].title).toBe("Khoản chuyển khoản của bạn chưa được ghi nhận");

      await as("a").post(`/api/v1/admin/payments/events/${items[0].id}/resolve`).send({}).expect(403);
      await as("admin").post("/api/v1/admin/payments/events/0190b0a0-0000-7000-8000-000000000000/resolve").send({}).expect(404);
      const first = await as("admin").post(`/api/v1/admin/payments/events/${items[0].id}/resolve`).send({}).expect(200);
      const again = await as("admin").post(`/api/v1/admin/payments/events/${items[0].id}/resolve`).send({}).expect(200);
      expect(again.body.resolvedAt).toBe(first.body.resolvedAt);
      expect(await prisma.auditLog.count({ where: { actorId: ids.admin, action: "payment.unapplied_resolved", targetId: items[0].id } })).toBe(1);
      expect((await prisma.paymentEvent.findUniqueOrThrow({ where: { id: items[0].id } })).resolvedById).toBe(ids.admin);
      // An ordinary applied event is not a reconciliation item.
      const applied = await prisma.paymentEvent.findFirstOrThrow({ where: { orderId: held.orderId, unappliedReason: null } });
      await as("admin").post(`/api/v1/admin/payments/events/${applied.id}/resolve`).send({}).expect(404);
    });

    it("keeps a transfer of the wrong amount, and an unknown code, for an admin", async () => {
      const held = await heldAt(2);
      await transfer({ content: held.instruction.transferContent, transferAmount: 349_999 }).expect(200);
      expect((await unappliedOf(held.orderId)).map((item) => item.unappliedReason)).toEqual(["AMOUNT_MISMATCH"]);
      expect((await prisma.order.findUniqueOrThrow({ where: { id: held.orderId } })).status).toBe("PENDING");
      await transfer({ content: "IWQQQQQQQQQQ ghost" }).expect(200);
      const ghost = await prisma.paymentEvent.findFirstOrThrow({ where: { provider: "sepay", unappliedReason: "UNKNOWN_CODE", eventId: String(transactionId) } });
      expect(ghost).toMatchObject({ orderId: null, amountVnd: 350_000 });
      // The right amount afterwards still confirms the order.
      await transfer({ content: held.instruction.transferContent }).expect(200);
      expect((await prisma.order.findUniqueOrThrow({ where: { id: held.orderId } })).status).toBe("PAID");
    });

    it("keeps a payload it cannot read when it has an id, and accepts an amount written as text", async () => {
      const held = await heldAt(3);
      const code = held.instruction.transferContent;
      const garbled = ++transactionId;
      await http().post("/api/v1/payments/webhook/sepay").set(AUTH).set("Content-Type", "application/json").send(payload({ id: garbled, content: code, transferAmount: "lots" })).expect(200);
      expect(await prisma.paymentEvent.findFirstOrThrow({ where: { provider: "sepay", eventId: String(garbled) } })).toMatchObject({ unappliedReason: "UNREADABLE", orderId: null });
      expect((await prisma.order.findUniqueOrThrow({ where: { id: held.orderId } })).status).toBe("PENDING");
      await transfer({ content: code, transferAmount: "350000" }).expect(200);
      expect((await prisma.order.findUniqueOrThrow({ where: { id: held.orderId } })).status).toBe("PAID");
    });

    it("applies two simultaneous transfers for one order once, and keeps the other for an admin", async () => {
      const held = await heldAt(4);
      const content = held.instruction.transferContent;
      const ids = [transactionId + 1, transactionId + 2].map(String);
      const results = (await whileLocked(held.orderId, [() => transfer({ content }).then((r) => r), () => transfer({ content }).then((r) => r)])) as { status: number }[];
      expect(results.map((response) => response.status)).toEqual([200, 200]);
      expect((await prisma.order.findUniqueOrThrow({ where: { id: held.orderId } })).status).toBe("PAID");
      expect((await prisma.booking.findUniqueOrThrow({ where: { id: held.bookingId } })).status).toBe("CONFIRMED");
      expect(await ledgerOf(held.orderId)).toHaveLength(3);
      // One transfer was applied, the other kept for an admin: whichever got the order first.
      const kept = await unappliedOf(held.orderId);
      expect(kept.map((item) => item.unappliedReason)).toEqual(["ALREADY_SETTLED"]);
      const applied = await prisma.paymentEvent.findMany({ where: { orderId: held.orderId, unappliedReason: null } });
      expect([...applied.map((event) => event.eventId), ...kept.map((item) => item.eventId)].sort()).toEqual(ids);
    });

    it("rolls the event back when applying fails, so SePay's retry applies it once", async () => {
      const held = await heldAt(5);
      const body = payload({ id: ++transactionId, content: held.instruction.transferContent });
      const send = () => http().post("/api/v1/payments/webhook/sepay").set(AUTH).set("Content-Type", "application/json").send(body);
      const service = paymentsService as unknown as { rowsFor: (...args: unknown[]) => unknown };
      const real = service.rowsFor;
      service.rowsFor = () => {
        throw new Error("simulated failure while applying");
      };
      try {
        expect((await send()).status).toBe(500);
      } finally {
        service.rowsFor = real;
      }
      expect(await prisma.paymentEvent.count({ where: { provider: "sepay", eventId: String(transactionId) } })).toBe(0);
      expect((await prisma.order.findUniqueOrThrow({ where: { id: held.orderId } })).status).toBe("PENDING");
      expect((await send().expect(200)).body).toEqual({ success: true });
      expect((await prisma.order.findUniqueOrThrow({ where: { id: held.orderId } })).status).toBe("PAID");
      expect(await ledgerOf(held.orderId)).toHaveLength(3);
      // A true duplicate is still a success and changes nothing.
      expect((await send().expect(200)).body).toEqual({ success: true });
      expect(await ledgerOf(held.orderId)).toHaveLength(3);
      expect(await prisma.paymentEvent.count({ where: { provider: "sepay", eventId: String(transactionId) } })).toBe(1);
    });

    it("never loses a payment that races a cancellation, in either order", async () => {
      // Cancelled long before the money: it is taken in and marked for return.
      const early = await heldAt(6);
      expect((await as("a").post(`/api/v1/bookings/${early.bookingId}/cancel`).send({}).expect(200)).body).toMatchObject({ refund: "NONE", refundManual: false });
      await transfer({ content: early.instruction.transferContent }).expect(200);
      await expectReturnedByHand(early);

      // The payment lands between the learner's cancel reading the hold and writing the cancellation (done here, inside the
      // held lock, exactly as the webhook does it). The cancel finds the lesson paid and confirmed and gives the full
      // refund, however close the lesson is: they cancelled an unpaid hold.
      const paidFirst = await heldAt(7);
      const soon = new Date(Date.now() + 3 * 3_600_000);
      await prisma.booking.update({ where: { id: paidFirst.bookingId }, data: { startsAt: soon, endsAt: new Date(soon.getTime() + 3_600_000) } });
      const [cancelled] = (await whileLocked(paidFirst.orderId, [() => as("a").post(`/api/v1/bookings/${paidFirst.bookingId}/cancel`).send({}).then((r) => r)], async (tx) => {
        const order = await tx.order.update({ where: { id: paidFirst.orderId }, data: { status: "PAID", paidAt: new Date() } });
        await tx.booking.update({ where: { id: paidFirst.bookingId }, data: { status: "CONFIRMED" } });
        await tx.ledgerEntry.createMany({ data: paymentRows(splitAmount(order.amountVnd, order.commissionBps)).map((row) => ({ orderId: order.id, account: row.account, type: row.type, amountVnd: row.amountVnd, tutorProfileId: order.tutorProfileId, testMode: false })) });
      })) as { status: number; body: unknown }[];
      expect(cancelled).toMatchObject({ status: 200, body: { refund: "FULL", refundManual: true } });
      await expectReturnedByHand(paidFirst);

      // A real transfer and a real cancel at the same moment: whoever gets the order first, the end is the same.
      const together = await heldAt(8);
      await whileLocked(together.orderId, [() => as("a").post(`/api/v1/bookings/${together.bookingId}/cancel`).send({}).then((r) => r), () => transfer({ content: together.instruction.transferContent }).then((r) => r)]);
      await expectReturnedByHand(together);
    });

    it("answers the webhook even when a notification fails after the commit", async () => {
      const held = await heldAt(9);
      await prisma.order.update({ where: { id: held.orderId }, data: { expiresAt: new Date(Date.now() - 1000) } });
      await paymentsService.sweep();
      const service = paymentsService as unknown as { notifyAdmins: (...args: unknown[]) => Promise<unknown> };
      const real = service.notifyAdmins;
      service.notifyAdmins = () => Promise.reject(new Error("notification store down"));
      try {
        expect((await transfer({ content: held.instruction.transferContent }).expect(200)).body).toEqual({ success: true });
      } finally {
        service.notifyAdmins = real;
      }
      // The reversal was part of the payment's own transaction, so the order is already marked for return.
      expect(await prisma.order.findUniqueOrThrow({ where: { id: held.orderId } })).toMatchObject({ status: "REFUNDED", manualRefundDueAt: expect.any(Date), refundPendingAt: null });
      expect(await ledgerOf(held.orderId)).toHaveLength(6);
    });

    it("refunds a disputed bank-transfer lesson by hand, and says so to a cancelling learner", async () => {
      const held = await heldAt(10);
      await transfer({ content: held.instruction.transferContent }).expect(200);
      const endsAt = new Date(Date.now() - 3_600_000);
      await prisma.booking.update({ where: { id: held.bookingId }, data: { startsAt: new Date(endsAt.getTime() - 3_600_000), endsAt } });
      await as("a").post(`/api/v1/bookings/${held.bookingId}/dispute`).send({ reason: "TUTOR_NO_SHOW" }).expect(201);
      const dispute = await prisma.dispute.findUniqueOrThrow({ where: { bookingId: held.bookingId } });
      await as("admin").post(`/api/v1/admin/disputes/${dispute.id}/resolve`).send({ decision: "REFUND", note: "Tutor vắng mặt." }).expect(200);
      expect(await prisma.order.findUniqueOrThrow({ where: { id: held.orderId } })).toMatchObject({ status: "REFUNDED", manualRefundDueAt: expect.any(Date), manualRefundDoneAt: null });
      const overview = (await as("admin").get("/api/v1/admin/payments").expect(200)).body;
      expect(overview.orders.find((order: { id: string }) => order.id === held.orderId)).toMatchObject({ manualRefundDueAt: expect.any(String), manualRefundDoneAt: null });
      await as("admin").post(`/api/v1/admin/payments/${held.orderId}/manual-refund-done`).send({}).expect(200);
      expect((await prisma.order.findUniqueOrThrow({ where: { id: held.orderId } })).manualRefundDoneById).toBe(ids.admin);
      expect(await prisma.auditLog.count({ where: { actorId: ids.admin, action: "payment.manual_refund_done", targetId: held.orderId } })).toBe(1);
      await as("admin").post("/api/v1/admin/payments/0190b0a0-0000-7000-8000-000000000000/manual-refund-done").send({}).expect(404);

      // A refunded cancellation says the refund is manual, even if the server now runs another provider.
      const other = await heldAt(11);
      await transfer({ content: other.instruction.transferContent }).expect(200);
      const service = paymentsService as unknown as { provider: unknown };
      const real = service.provider;
      service.provider = new UnavailablePaymentProvider();
      try {
        expect((await as("a").post(`/api/v1/bookings/${other.bookingId}/cancel`).send({}).expect(200)).body).toMatchObject({ refund: "FULL", refundManual: true });
      } finally {
        service.provider = real;
      }
      expect(await prisma.order.findUniqueOrThrow({ where: { id: other.orderId } })).toMatchObject({ status: "REFUNDED", manualRefundDueAt: expect.any(Date) });
    });
  });

});
