import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { HttpExceptionFilter } from "../src/common/filters/http-exception.filter";
import { EMAIL_PROVIDER, type EmailProvider } from "../src/messaging/email-provider";
import { createPaymentProvider, InvalidSignatureError, PAYMENT_PROVIDER, PayosApiError, PayosPaymentProvider, payosConfigFromEnv, refundsByHand, type PayosConfig } from "../src/payments/payment-provider";
import { createRequestSignatureString, descriptionFor, generateOrderCode, isOurOrderCode, ORDER_CODE_MAX, ORDER_CODE_MIN, parsePayosWebhook, payosSignatureString, signPayos } from "../src/payments/payos.rules";

const CONFIG: PayosConfig = { clientId: "test-client-id", apiKey: "test-payos-api-key-0123456789", checksumKey: "test-payos-checksum-key-abcdef0123456789", apiBase: "https://api-merchant.payos.test" };
const ENV = { PAYOS_CLIENT_ID: CONFIG.clientId, PAYOS_API_KEY: CONFIG.apiKey, PAYOS_CHECKSUM_KEY: CONFIG.checksumKey };

/** The `data` of a payOS webhook (payos.vn/docs), with only the fields that vary. */
const webhookData = (over: Record<string, unknown> = {}) => ({
  orderCode: 1_234_567_890_123,
  amount: 350_000,
  description: "IW0000123",
  accountNumber: "12345678",
  reference: "TF230204212323",
  transactionDateTime: "2026-11-29 11:08:33",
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

/** A webhook body signed the way payOS signs it. */
const signed = (data: Record<string, unknown>, over: Record<string, unknown> = {}, key = CONFIG.checksumKey) =>
  JSON.stringify({ code: "00", desc: "success", success: true, data, signature: signPayos(key, payosSignatureString(data)), ...over });

describe("payOS rules (PAY-04)", () => {
  it("signs a webhook over the sorted keys of data, with null as an empty value", () => {
    expect(payosSignatureString({ orderCode: 123, amount: 3000, description: "VQRIO123", counterAccountName: null, virtualAccountName: undefined, reference: "null" })).toBe(
      "amount=3000&counterAccountName=&description=VQRIO123&orderCode=123&reference=&virtualAccountName=",
    );
    expect(payosSignatureString({ b: 1, a: [{ z: 1, y: 2 }] })).toBe('a=[{"y":2,"z":1}]&b=1');
  });

  it("builds the create-link signature string in the documented order", () => {
    expect(createRequestSignatureString({ amount: 350_000, cancelUrl: "https://x.test/c", description: "IW0000123", orderCode: 1_234_567_890_123, returnUrl: "https://x.test/r" })).toBe(
      "amount=350000&cancelUrl=https://x.test/c&description=IW0000123&orderCode=1234567890123&returnUrl=https://x.test/r",
    );
  });

  it("makes order codes well above the documentation's samples, unique, and a description within 9 characters", () => {
    const codes = new Set(Array.from({ length: 500 }, () => generateOrderCode()));
    expect(codes.size).toBe(500);
    for (const code of codes) {
      expect(isOurOrderCode(code)).toBe(true);
      expect(code).toBeGreaterThanOrEqual(ORDER_CODE_MIN);
      expect(code).toBeLessThan(ORDER_CODE_MAX);
      expect(Number.isSafeInteger(code)).toBe(true);
      expect(descriptionFor(code)).toMatch(/^IW\d{7}$/);
    }
    expect(isOurOrderCode(123)).toBe(false);
    expect(isOurOrderCode(Number.MAX_SAFE_INTEGER)).toBe(false);
  });

  it("reads the envelope of a webhook, and refuses what has no signature or data", () => {
    expect(parsePayosWebhook(JSON.parse(signed(webhookData())))).toMatchObject({ success: true, code: "00" });
    for (const bad of [null, "x", {}, { data: {} }, { signature: "abc" }, { signature: "abc", data: [] }, { signature: "", data: {} }]) expect(parsePayosWebhook(bad)).toBeNull();
  });
});

describe("payOS provider (PAY-04)", () => {
  const provider = new PayosPaymentProvider(CONFIG);
  const verify = (body: string) => provider.verifyWebhook({}, body);

  it("applies a signed payment, reading the order code and amount", () => {
    expect(verify(signed(webhookData()))).toEqual({ eventId: "payos:124c33293c43417ab7879e14c8d9eb18:TF230204212323", reference: "1234567890123", type: "PAID", amountVnd: 350_000 });
  });

  it("rejects a bad, missing, or unparseable signature before reading anything", () => {
    const data = webhookData();
    expect(() => verify(signed(data, {}, "another-checksum-key"))).toThrow(InvalidSignatureError);
    expect(() => verify(signed(data, { signature: "" }))).toThrow(InvalidSignatureError);
    expect(() => verify(JSON.stringify({ success: true, data }))).toThrow(InvalidSignatureError);
    expect(() => verify(JSON.stringify({ success: true, signature: "abc" }))).toThrow(InvalidSignatureError);
    expect(() => verify("[]")).toThrow(InvalidSignatureError);
    expect(() => verify("not json")).toThrow(SyntaxError);
    // A body changed after signing.
    const tampered = JSON.parse(signed(data));
    tampered.data.amount = 1;
    expect(() => verify(JSON.stringify(tampered))).toThrow(InvalidSignatureError);
    // The signature is compared as hex whatever its case.
    const upper = JSON.parse(signed(data));
    upper.signature = upper.signature.toUpperCase();
    expect(verify(JSON.stringify(upper))).toMatchObject({ type: "PAID" });
  });

  it("acknowledges payOS's sample payload and orders that are not ours, without keeping them", () => {
    const sample = { orderCode: 123, amount: 3000, description: "VQRIO123", accountNumber: "12345678", reference: "TF230204212323", transactionDateTime: "2023-02-04 18:25:00", currency: "VND", paymentLinkId: "124c33293c43417ab7879e14c8d9eb18", code: "00", desc: "success", counterAccountBankId: "", counterAccountBankName: "", counterAccountName: "", counterAccountNumber: "", virtualAccountName: "", virtualAccountNumber: "" };
    expect(verify(signed(sample))).toBeNull();
    // Readable but not ours.
    expect(verify(signed(webhookData({ orderCode: 5 })))).toBeNull();
  });

  it("keeps a signed payment whose order code cannot be read, for an admin, with no order to link", () => {
    for (const orderCode of ["oops", null, 12.5]) {
      expect(verify(signed(webhookData({ orderCode }))), String(orderCode)).toMatchObject({ type: "UNREADABLE", reference: "", references: [], eventId: "payos:124c33293c43417ab7879e14c8d9eb18:TF230204212323" });
    }
    expect(verify(signed(webhookData({ orderCode: "oops", paymentLinkId: null, reference: null })))).toMatchObject({ type: "UNREADABLE", eventId: expect.stringMatching(/^payos:unreadable:/) });
    // Not signed as paid: nothing to keep.
    expect(verify(signed(webhookData({ orderCode: "oops", code: "01" })))).toBeNull();
  });

  it("decides on the signed data only: the unsigned envelope can neither make nor break a payment", () => {
    const paid = { orderCode: 1_234_567_890_123, amount: 350_000, type: "PAID" };
    // Envelope says failed, signed data says paid: paid. Envelope says success, signed data says not paid: nothing.
    expect(verify(signed(webhookData(), { success: false, code: "01" }))).toMatchObject({ type: paid.type, amountVnd: paid.amount });
    expect(verify(signed(webhookData(), { success: "true" }))).toMatchObject({ type: "PAID" });
    expect(verify(signed(webhookData({ code: "01" }), { success: true, code: "00" }))).toBeNull();
    expect(verify(signed(webhookData({ code: "01" }), { success: false, code: "01" }))).toBeNull();
    // Whatever the envelope, the event id is the signed one, so a forged envelope cannot squat it.
    expect(verify(signed(webhookData(), { success: false }))?.eventId).toBe(verify(signed(webhookData()))?.eventId);
    // Signed as paid but with an unreadable amount: kept for an admin.
    expect(verify(signed(webhookData({ amount: "lots" })))).toMatchObject({ type: "UNREADABLE", reference: "1234567890123" });
  });

  it("reads an in-range order code written as text, and tells two bank transactions of one link apart", () => {
    expect(verify(signed(webhookData({ orderCode: "1234567890123" })))).toMatchObject({ type: "PAID", reference: "1234567890123" });
    const first = verify(signed(webhookData({ reference: "TF1" })));
    const second = verify(signed(webhookData({ reference: "TF2" })));
    expect(first?.eventId).not.toBe(second?.eventId);
    expect(first?.eventId).toBe(verify(signed(webhookData({ reference: "TF1" })))?.eventId);
    // No bank reference: the link alone.
    expect(verify(signed(webhookData({ reference: null })))).toMatchObject({ eventId: "payos:124c33293c43417ab7879e14c8d9eb18" });
    expect(verify(signed(webhookData({ reference: "null" })))).toMatchObject({ eventId: "payos:124c33293c43417ab7879e14c8d9eb18" });
  });

  it("keeps a successful payment it cannot read for an admin", () => {
    expect(verify(signed(webhookData({ amount: "lots" })))).toMatchObject({ type: "UNREADABLE", reference: "1234567890123", eventId: "payos:124c33293c43417ab7879e14c8d9eb18:TF230204212323" });
    expect(verify(signed(webhookData({ code: "99" })))).toBeNull();
    expect(verify(signed(webhookData({ paymentLinkId: null, amount: -1 })))).toMatchObject({ type: "UNREADABLE", eventId: "payos:order-1234567890123:TF230204212323" });
  });

  it("has no refund API: a refund is by hand", async () => {
    expect(provider).toMatchObject({ name: "payos", isTestMode: false, available: true, manualRefund: true });
    expect(refundsByHand("payos")).toBe(true);
    expect(refundsByHand("sepay")).toBe(true);
    expect(refundsByHand("mock")).toBe(false);
    await expect(provider.refund()).rejects.toThrow(/by hand|manual/i);
  });

  describe("create link", () => {
    type Call = { url: string; init: { method: string; headers: Record<string, string>; body: string; signal: AbortSignal } };
    const stub = (reply: unknown, status = 200) => {
      const calls: Call[] = [];
      const fetchImpl = async (url: string, init: Call["init"]) => {
        calls.push({ url, init });
        return { status, json: async () => reply };
      };
      return { calls, fetchImpl };
    };
    const ok = (checkoutUrl = "https://pay.payos.vn/web/abc") => ({ code: "00", desc: "success", data: { checkoutUrl, paymentLinkId: "abc", status: "PENDING" }, signature: "x" });
    const input = { orderId: "o", amountVnd: 350_000, description: "IELTS Water tutoring", returnUrl: "https://web.test/bookings" };

    it("sends the signed body with the keys in headers, and maps the answer", async () => {
      const { calls, fetchImpl } = stub(ok());
      const expiresAt = new Date(Date.now() + 15 * 60_000);
      const checkout = await new PayosPaymentProvider(CONFIG, fetchImpl).createCheckout({ ...input, expiresAt });
      expect(calls).toHaveLength(1);
      expect(calls[0].url).toBe("https://api-merchant.payos.test/v2/payment-requests");
      expect(calls[0].init.method).toBe("POST");
      expect(calls[0].init.headers).toMatchObject({ "x-client-id": CONFIG.clientId, "x-api-key": CONFIG.apiKey, "Content-Type": "application/json" });
      const body = JSON.parse(calls[0].init.body);
      expect(body).toMatchObject({ amount: 350_000, returnUrl: input.returnUrl, cancelUrl: input.returnUrl, expiredAt: Math.floor(expiresAt.getTime() / 1000) });
      expect(isOurOrderCode(body.orderCode)).toBe(true);
      expect(body.description).toBe(descriptionFor(body.orderCode));
      expect(body.description.length).toBeLessThanOrEqual(9);
      expect(body.signature).toBe(signPayos(CONFIG.checksumKey, createRequestSignatureString(body)));
      expect(JSON.stringify(body)).not.toContain(CONFIG.checksumKey);
      expect(checkout).toEqual({ reference: String(body.orderCode), redirectUrl: "https://pay.payos.vn/web/abc" });
    });

    it("leaves expiredAt out when there is no hold to follow", async () => {
      const { calls, fetchImpl } = stub(ok());
      await new PayosPaymentProvider(CONFIG, fetchImpl).createCheckout(input);
      expect(JSON.parse(calls[0].init.body)).not.toHaveProperty("expiredAt");
    });

    it("surfaces an error code without printing a key", async () => {
      const { fetchImpl } = stub({ code: "231", desc: "Đơn thanh toán đã tồn tại", data: null });
      const failing = new PayosPaymentProvider(CONFIG, fetchImpl).createCheckout(input);
      await expect(failing).rejects.toBeInstanceOf(PayosApiError);
      await expect(failing).rejects.toThrow(/231/);
      try {
        await new PayosPaymentProvider(CONFIG, fetchImpl).createCheckout(input);
      } catch (error) {
        for (const secret of [CONFIG.apiKey, CONFIG.checksumKey, CONFIG.clientId]) expect(String(error)).not.toContain(secret);
      }
    });

    it("refuses a checkout address that is not a payOS page over https", async () => {
      for (const url of ["http://pay.payos.vn/web/abc", "https://evil.example/pay", "https://payos.vn.evil.example/x", "https://notpayos.vn/x", "javascript:alert(1)", "not a url"]) {
        await expect(new PayosPaymentProvider(CONFIG, stub(ok(url)).fetchImpl).createCheckout(input), url).rejects.toBeInstanceOf(PayosApiError);
      }
      await expect(new PayosPaymentProvider(CONFIG, stub(ok("https://payos.vn/web/abc")).fetchImpl).createCheckout(input)).resolves.toMatchObject({ redirectUrl: "https://payos.vn/web/abc" });
    });

    it("gives up on a payOS that never answers", async () => {
      const hang = (_url: string, init: { signal: AbortSignal }) => new Promise<never>((_resolve, reject) => init.signal.addEventListener("abort", () => reject(new Error("aborted"))));
      const slow = new PayosPaymentProvider(CONFIG, hang as never, 20);
      await expect(slow.createCheckout(input)).rejects.toThrow(/in time/);
      await expect(slow.cancelCheckout("1234567890123")).rejects.toThrow(/in time/);
    });

    it("cancels a payment link by order code, and reports a refusal without a key", async () => {
      const { calls, fetchImpl } = stub({ code: "00", desc: "success", data: {} });
      await new PayosPaymentProvider(CONFIG, fetchImpl).cancelCheckout("1234567890123");
      expect(calls[0].url).toBe("https://api-merchant.payos.test/v2/payment-requests/1234567890123/cancel");
      expect(calls[0].init.headers).toMatchObject({ "x-client-id": CONFIG.clientId, "x-api-key": CONFIG.apiKey });
      expect(JSON.parse(calls[0].init.body)).toHaveProperty("cancellationReason");
      const refused = await new PayosPaymentProvider(CONFIG, stub({ code: "101", desc: "no" }).fetchImpl).cancelCheckout("1").catch((error: unknown) => error);
      expect(refused).toBeInstanceOf(PayosApiError);
      expect(String(refused)).not.toContain(CONFIG.apiKey);
    });

    it("fails clearly on a rate limit, a garbled answer, and an unreachable payOS", async () => {
      await expect(new PayosPaymentProvider(CONFIG, stub({}, 429).fetchImpl).createCheckout(input)).rejects.toThrow(/429/);
      await expect(new PayosPaymentProvider(CONFIG, stub("<html>").fetchImpl).createCheckout(input)).rejects.toBeInstanceOf(PayosApiError);
      await expect(new PayosPaymentProvider(CONFIG, stub({ code: "00", data: {} }).fetchImpl).createCheckout(input)).rejects.toBeInstanceOf(PayosApiError);
      const down = async () => {
        throw new Error(`connect ECONNREFUSED with ${CONFIG.apiKey}`);
      };
      const error = await new PayosPaymentProvider(CONFIG, down).createCheckout(input).catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(PayosApiError);
      expect(String(error)).not.toContain(CONFIG.apiKey);
    });
  });

  it("checks its variables at start-up, names every problem and prints no value", () => {
    expect(() => createPaymentProvider({ PAYMENT_PROVIDER: "payos" })).toThrow(/PAYOS_CLIENT_ID.*PAYOS_API_KEY.*PAYOS_CHECKSUM_KEY/);
    expect(() => createPaymentProvider({ ...ENV, PAYMENT_PROVIDER: "payos", PAYOS_CHECKSUM_KEY: "" })).toThrow(/PAYOS_CHECKSUM_KEY/);
    expect(() => createPaymentProvider({ ...ENV, PAYMENT_PROVIDER: "payos", PAYOS_API_BASE: "ftp://elsewhere" })).toThrow(/PAYOS_API_BASE/);
    try {
      createPaymentProvider({ ...ENV, PAYMENT_PROVIDER: "payos", PAYOS_CHECKSUM_KEY: "", PAYOS_API_BASE: "nope" });
    } catch (error) {
      for (const secret of [CONFIG.apiKey, CONFIG.clientId]) expect(String(error)).not.toContain(secret);
    }
    expect(payosConfigFromEnv(ENV)).toMatchObject({ apiBase: "https://api-merchant.payos.vn" });
  });

  it("is allowed in production (real money) while the mock still is not", () => {
    expect(createPaymentProvider({ ...ENV, NODE_ENV: "production", PAYMENT_PROVIDER: "payos" })).toMatchObject({ name: "payos", available: true, isTestMode: false, manualRefund: true });
    expect(() => createPaymentProvider({ PAYMENT_PROVIDER: "paypal" })).toThrow(/payos/);
  });
});

/**
 * A fake payOS against the real database: booking, signed webhooks, duplicates, wrong amounts, late money.
 * No call leaves the machine (payOS's create-link is a stub).
 *   TEST_DATABASE_URL=postgresql://… npx vitest run test/payos.e2e-spec.ts
 */
const DATABASE_URL = process.env.TEST_DATABASE_URL;

describe.skipIf(!DATABASE_URL)("paying through payOS (PAY-04, real database)", () => {
  const email: EmailProvider = { send: async () => undefined };
  const sent: { body: Record<string, unknown> }[] = [];
  const cancelled: string[] = [];
  const fetchImpl = async (url: string, init: { body: string }) => {
    const body = JSON.parse(init.body) as Record<string, unknown>;
    if (url.endsWith("/cancel")) {
      cancelled.push(url.split("/").slice(-2)[0]);
      return { status: 200, json: async () => ({ code: "00", desc: "success", data: {} }) };
    }
    sent.push({ body });
    return { status: 200, json: async () => ({ code: "00", desc: "success", data: { checkoutUrl: `https://pay.payos.vn/web/${body.orderCode}`, paymentLinkId: `link-${body.orderCode}`, status: "PENDING" }, signature: "x" }) };
  };
  const payos = new PayosPaymentProvider(CONFIG, fetchImpl);
  let app: INestApplication;
  let prisma: import("../src/prisma/prisma.service").PrismaService;
  let paymentsService: import("../src/payments/payments.service").PaymentsService;
  const original = { DATABASE_URL: process.env.DATABASE_URL, AUTH_EMAIL_VERIFICATION: process.env.AUTH_EMAIL_VERIFICATION };
  const http = () => request(app.getHttpServer());
  const stamp = Date.now();
  const emails = { tutor: `po-t-${stamp}@example.test`, a: `po-a-${stamp}@example.test`, admin: `po-m-${stamp}@example.test` };
  const cookies: Record<keyof typeof emails, string> = { tutor: "", a: "", admin: "" };
  const ids: Record<keyof typeof emails, string> = { tutor: "", a: "", admin: "" };
  let profileId = "";
  let slots: { startsAt: string }[] = [];
  const linkIds: string[] = [];

  const as = (who: keyof typeof emails) => ({
    get: (path: string) => http().get(path).set("Cookie", cookies[who]),
    post: (path: string) => http().post(path).set("Cookie", cookies[who]).set("Origin", "http://localhost:3000"),
    put: (path: string) => http().put(path).set("Cookie", cookies[who]).set("Origin", "http://localhost:3000"),
  });
  const book = (startsAt: string) => as("a").post(`/api/v1/tutors/${profileId}/bookings`).send({ startsAt });
  const hook = (body: string) => http().post("/api/v1/payments/webhook/payos").set("Content-Type", "application/json").send(body);
  const pay = (orderCode: string, over: Record<string, unknown> = {}) => {
    const paymentLinkId = `po-${stamp}-${linkIds.length}`;
    linkIds.push(`payos:${paymentLinkId}:${webhookData().reference}`);
    return hook(signed(webhookData({ orderCode: Number(orderCode), paymentLinkId, ...over })));
  };
  const ledgerOf = (orderId: string) => prisma.ledgerEntry.findMany({ where: { orderId }, orderBy: { createdAt: "asc" } });
  // Other suites sweep the shared database into the future; a long hold keeps this order pending while it runs.
  const heldAt = async (index: number) => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const body = (await book(slots[slots.length - 1 - index].startsAt).expect(201)).body as { bookingId: string; orderId: string; redirectUrl: string };
      const extended = await prisma.order.updateMany({ where: { id: body.orderId, status: "PENDING" }, data: { expiresAt: new Date(Date.now() + 72 * 3_600_000) } });
      if (extended.count === 1) return body;
    }
    throw new Error("could not hold a slot");
  };

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.AUTH_EMAIL_VERIFICATION = "optional";
    const { AppModule } = await import("../src/app.module");
    const { PrismaService } = await import("../src/prisma/prisma.service");
    const { PaymentsService } = await import("../src/payments/payments.service");
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EMAIL_PROVIDER).useValue(email).overrideProvider(PAYMENT_PROVIDER).useValue(payos).compile();
    app = moduleRef.createNestApplication({ rawBody: true });
    app.setGlobalPrefix("/api/v1");
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
    prisma = app.get(PrismaService);
    paymentsService = app.get(PaymentsService);
    for (const key of Object.keys(emails) as (keyof typeof emails)[]) {
      const response = await http().post("/api/v1/auth/register").send({ email: emails[key], password: `payos-test-password-${key}` }).expect(201);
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
      await prisma.paymentEvent.deleteMany({ where: { OR: [{ orderId: { in: orderIds } }, { provider: "payos", eventId: { in: linkIds } }] } });
      if (orderIds.length) await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
      await prisma.notification.deleteMany({ where: { userId: ids.admin } });
      await prisma.user.deleteMany({ where: { email: { in: Object.values(emails) } } });
    }
    await app?.close();
    process.env.DATABASE_URL = original.DATABASE_URL;
    if (original.AUTH_EMAIL_VERIFICATION === undefined) delete process.env.AUTH_EMAIL_VERIFICATION;
    else process.env.AUTH_EMAIL_VERIFICATION = original.AUTH_EMAIL_VERIFICATION;
  });

  it("answers a booking with payOS's payment page, expiring with the hold", async () => {
    expect((await http().get(`/api/v1/tutors/${profileId}/slots`).expect(200)).body).toMatchObject({ paymentsAvailable: true, testMode: false, paymentProvider: "payos" });
    const before = Date.now();
    const held = await book(slots[3].startsAt).expect(201);
    expect(held.body).toMatchObject({ amountVnd: 350_000, paymentProvider: "payos", testMode: false, holdMinutes: 15, instruction: null, redirectUrl: expect.stringMatching(/^https:\/\/pay\.payos\.vn\/web\//) });
    expect(JSON.stringify(held.body)).not.toContain(CONFIG.checksumKey);
    const call = sent[sent.length - 1].body;
    expect(call).toMatchObject({ amount: 350_000, returnUrl: expect.stringMatching(/\/bookings$/) });
    expect(Number(call.expiredAt) * 1000).toBeGreaterThan(before + 14 * 60_000);
    expect(Number(call.expiredAt) * 1000).toBeLessThanOrEqual(Date.now() + 15 * 60_000);
    const order = await prisma.order.findUniqueOrThrow({ where: { id: held.body.orderId } });
    expect(order).toMatchObject({ provider: "payos", testMode: false, providerReference: String(call.orderCode) });
    const mine = (await as("a").get("/api/v1/bookings/mine").expect(200)).body.find((row: { id: string }) => row.id === held.body.bookingId);
    expect(mine).toMatchObject({ status: "PENDING_PAYMENT", paymentInstruction: null, paymentReference: String(call.orderCode) });
    await as("a").post("/api/v1/payments/test/complete").send({ reference: order.providerReference, outcome: "PAID" }).expect(403);
  });

  it("releases the hold at once when payOS cannot make the link, or says the order code exists", async () => {
    for (const code of ["20", "231"]) await refusedBy(code, code === "231" ? "Đơn thanh toán đã tồn tại" : "Invalid signature");
  });

  const refusedBy = async (code: string, desc: string) => {
    const failing = new PayosPaymentProvider(CONFIG, async () => ({ status: 200, json: async () => ({ code, desc }) }));
    const service = paymentsService as unknown as { provider: unknown };
    const real = service.provider;
    service.provider = failing;
    try {
      await book(slots[slots.length - 1].startsAt).expect(503);
    } finally {
      service.provider = real;
    }
    const held = await prisma.booking.findFirst({ where: { tutorProfileId: profileId, startsAt: new Date(slots[slots.length - 1].startsAt) }, orderBy: { createdAt: "desc" } });
    expect(held?.status).toBe("CANCELLED");
    expect(await prisma.order.findFirst({ where: { bookingId: held?.id }, select: { status: true } })).toEqual({ status: "CANCELLED" });
  };

  it("rejects an unsigned webhook, ignores the sample, and flags a wrong amount", async () => {
    const held = await heldAt(1);
    const orderCode = (await prisma.order.findUniqueOrThrow({ where: { id: held.orderId } })).providerReference as string;
    await hook(signed(webhookData({ orderCode: Number(orderCode) }), {}, "wrong-key")).expect(401);
    await hook(JSON.stringify({ success: true, data: webhookData({ orderCode: Number(orderCode) }) })).expect(401);
    // The sample payOS sends when the webhook is set: acknowledged, not stored, nothing flagged.
    const events = await prisma.paymentEvent.count({ where: { provider: "payos" } });
    expect((await hook(signed(webhookData({ orderCode: 123, amount: 3000, description: "VQRIO123" }))).expect(200)).body).toEqual({ success: true });
    expect(await prisma.paymentEvent.count({ where: { provider: "payos" } })).toBe(events);
    // Wrong amount: on record against the order for an admin, never confirmed.
    await pay(orderCode, { amount: 349_999 }).expect(200);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: held.orderId } })).status).toBe("PENDING");
    expect((await prisma.paymentEvent.findMany({ where: { orderId: held.orderId } })).map((event) => [event.unappliedReason, event.amountVnd])).toEqual([["AMOUNT_MISMATCH", 349_999]]);
    // A code that is nobody's, but in our range: kept for an admin.
    await pay(String(ORDER_CODE_MIN + 7)).expect(200);
    expect(await prisma.paymentEvent.count({ where: { provider: "payos", unappliedReason: "UNKNOWN_CODE", amountVnd: 350_000 } })).toBeGreaterThanOrEqual(1);
  });

  it("confirms on a payment once, and a replay changes nothing", async () => {
    const held = await heldAt(2);
    const orderCode = (await prisma.order.findUniqueOrThrow({ where: { id: held.orderId } })).providerReference as string;
    const body = signed(webhookData({ orderCode: Number(orderCode), paymentLinkId: `po-${stamp}-replay` }));
    linkIds.push(`payos:po-${stamp}-replay:${webhookData().reference}`);
    expect((await hook(body).expect(200)).body).toEqual({ success: true });
    expect((await hook(body).expect(200)).body).toEqual({ success: true });

    const booking = await prisma.booking.findUniqueOrThrow({ where: { id: held.bookingId }, include: { order: true } });
    expect(booking.status).toBe("CONFIRMED");
    expect(booking.order).toMatchObject({ status: "PAID", testMode: false, manualRefundDueAt: null });
    expect((await ledgerOf(held.orderId)).map((row) => [row.account, row.type, row.amountVnd])).toEqual([
      ["LEARNER", "CHARGE", -350_000],
      ["PLATFORM", "COMMISSION", 70_000],
      ["TUTOR", "TUTOR_EARNING", 280_000],
    ]);
    expect(await prisma.paymentEvent.count({ where: { orderId: held.orderId, type: "PAID" } })).toBe(1);
    const overview = (await as("admin").get("/api/v1/admin/payments").expect(200)).body;
    expect(overview.orders.find((order: { id: string }) => order.id === held.orderId)).toMatchObject({ provider: "payos", transactionId: `payos:po-${stamp}-replay:${webhookData().reference}`, manualRefundDueAt: null });
  });

  it("keeps a second payment for a settled order for an admin, shown with its amount and memo", async () => {
    const held = await heldAt(3);
    const orderCode = (await prisma.order.findUniqueOrThrow({ where: { id: held.orderId } })).providerReference as string;
    await pay(orderCode).expect(200);
    await pay(orderCode).expect(200);
    expect(await ledgerOf(held.orderId)).toHaveLength(3);
    const kept = await prisma.paymentEvent.findMany({ where: { orderId: held.orderId, unappliedReason: { not: null } } });
    expect(kept.map((item) => item.unappliedReason)).toEqual(["ALREADY_SETTLED"]);
    const overview = (await as("admin").get("/api/v1/admin/payments").expect(200)).body;
    expect(overview.unapplied.find((item: { id: string }) => item.id === kept[0].id)).toMatchObject({ provider: "payos", reason: "ALREADY_SETTLED", amountVnd: 350_000, memo: "IW0000123" });
  });

  it("takes in money that arrives after the hold, and marks it for a manual refund", async () => {
    const held = await heldAt(4);
    const order = await prisma.order.findUniqueOrThrow({ where: { id: held.orderId } });
    await prisma.order.update({ where: { id: held.orderId }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await paymentsService.sweep();
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: held.bookingId } })).status).toBe("EXPIRED");
    await pay(order.providerReference as string).expect(200);
    expect(await prisma.order.findUniqueOrThrow({ where: { id: held.orderId } })).toMatchObject({ status: "REFUNDED", manualRefundDueAt: expect.any(Date), manualRefundDoneAt: null });
    const rows = await ledgerOf(held.orderId);
    expect(rows.reduce((sum, row) => sum + row.amountVnd, 0)).toBe(0);
    await as("admin").post(`/api/v1/admin/payments/${held.orderId}/manual-refund-done`).send({}).expect(200);
  });

  it("keeps a second real transaction on the same payment link, and still ignores an identical replay", async () => {
    const held = await heldAt(5);
    const orderCode = (await prisma.order.findUniqueOrThrow({ where: { id: held.orderId } })).providerReference as string;
    const paymentLinkId = `po-${stamp}-shared`;
    const send = (reference: string, amount = 350_000) => {
      linkIds.push(`payos:${paymentLinkId}:${reference}`);
      return hook(signed(webhookData({ orderCode: Number(orderCode), paymentLinkId, reference, amount })));
    };
    await send("TFA").expect(200);
    await send("TFA").expect(200);
    await send("TFB", 100_000).expect(200);
    const events = await prisma.paymentEvent.findMany({ where: { orderId: held.orderId }, orderBy: { receivedAt: "asc" } });
    expect(events.map((event) => [event.eventId, event.unappliedReason])).toEqual([
      [`payos:${paymentLinkId}:TFA`, null],
      [`payos:${paymentLinkId}:TFB`, "AMOUNT_MISMATCH"],
    ]);
    expect(await ledgerOf(held.orderId)).toHaveLength(3);
  });

  it("cancels the payOS link when the learner gives up an unpaid hold, and when a hold expires", async () => {
    const wait = async (code: string) => {
      for (let attempt = 0; attempt < 40 && !cancelled.includes(code); attempt += 1) await new Promise((resolve) => setTimeout(resolve, 25));
      return cancelled.includes(code);
    };
    const held = await heldAt(6);
    const code = (await prisma.order.findUniqueOrThrow({ where: { id: held.orderId } })).providerReference as string;
    await as("a").post(`/api/v1/bookings/${held.bookingId}/cancel`).send({}).expect(200);
    expect(await wait(code)).toBe(true);

    const lapsing = await heldAt(7);
    const lapsingCode = (await prisma.order.findUniqueOrThrow({ where: { id: lapsing.orderId } })).providerReference as string;
    await prisma.order.update({ where: { id: lapsing.orderId }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await paymentsService.sweep();
    expect(await wait(lapsingCode)).toBe(true);
  });

  it("releases the hold when the order code collides with an earlier order", async () => {
    const earlier = await heldAt(9);
    const taken = (await prisma.order.findUniqueOrThrow({ where: { id: earlier.orderId } })).providerReference as string;
    const colliding = Object.assign(Object.create(payos), { createCheckout: async () => ({ reference: taken, redirectUrl: "https://pay.payos.vn/web/x" }) });
    const service = paymentsService as unknown as { provider: unknown };
    const real = service.provider;
    service.provider = colliding;
    try {
      const target = slots[slots.length - 12].startsAt;
      await book(target).expect(503);
      const held = await prisma.booking.findFirst({ where: { tutorProfileId: profileId, startsAt: new Date(target) }, orderBy: { createdAt: "desc" }, include: { order: true } });
      expect(held).toMatchObject({ status: "CANCELLED", order: { status: "CANCELLED" } });
    } finally {
      service.provider = real;
    }
  });

  it("finishes the sweep when cancelling the payOS link fails", async () => {
    const held = await heldAt(10);
    await prisma.order.update({ where: { id: held.orderId }, data: { expiresAt: new Date(Date.now() - 1000) } });
    const service = paymentsService as unknown as { provider: unknown };
    const real = service.provider;
    service.provider = new PayosPaymentProvider(CONFIG, async () => {
      throw new Error("network down");
    });
    try {
      await expect(paymentsService.sweep()).resolves.toBeUndefined();
    } finally {
      service.provider = real;
    }
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: held.bookingId } })).status).toBe("EXPIRED");
    expect((await prisma.order.findUniqueOrThrow({ where: { id: held.orderId } })).status).toBe("EXPIRED");
  });

  it("is not stopped by a payOS that cannot cancel the link", async () => {
    const held = await heldAt(8);
    const service = paymentsService as unknown as { provider: unknown };
    const real = service.provider;
    service.provider = new PayosPaymentProvider(CONFIG, async () => {
      throw new Error("network down");
    });
    try {
      expect((await as("a").post(`/api/v1/bookings/${held.bookingId}/cancel`).send({}).expect(200)).body.status).toBe("CANCELLED");
    } finally {
      service.provider = real;
    }
  });
});
