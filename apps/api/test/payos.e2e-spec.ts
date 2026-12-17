import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { HttpExceptionFilter } from "../src/common/filters/http-exception.filter";
import { EMAIL_PROVIDER, type EmailProvider } from "../src/messaging/email-provider";
import { createPaymentProvider, InvalidSignatureError, PAYMENT_PROVIDER, PayosApiError, PayosPaymentProvider, UnavailablePaymentProvider, payosConfigFromEnv, refundsByHand, type PayosConfig } from "../src/payments/payment-provider";
import { paymentRows, splitAmount } from "../src/payments/payments.rules";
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
    // Old PAY-03 orders (SePay, removed in PAY-06) are still sent back by hand; a test fake or an unknown name is not.
    expect(refundsByHand("sepay")).toBe(true);
    expect(refundsByHand("fake")).toBe(false);
    expect(refundsByHand("seed")).toBe(false);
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

  it("is allowed in production (real money); the removed mock and SePay are refused as unknown", () => {
    expect(createPaymentProvider({ ...ENV, NODE_ENV: "production", PAYMENT_PROVIDER: "payos" })).toMatchObject({ name: "payos", available: true, isTestMode: false, manualRefund: true });
    expect(() => createPaymentProvider({ PAYMENT_PROVIDER: "paypal" })).toThrow(/payos/);
    for (const removed of ["mock", "sepay"]) expect(() => createPaymentProvider({ ...ENV, NODE_ENV: "production", PAYMENT_PROVIDER: removed })).toThrow(/Unknown PAYMENT_PROVIDER.*Supported: payos, none/);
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
      const response = await http().post("/api/v1/auth/register").send({ email: emails[key], password: `payos-test-password-${key}`, acceptTerms: true }).expect(201);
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
    expect(held.body).toMatchObject({ amountVnd: 350_000, paymentProvider: "payos", testMode: false, holdMinutes: 15, redirectUrl: expect.stringMatching(/^https:\/\/pay\.payos\.vn\/web\//) });
    expect(held.body).not.toHaveProperty("instruction");
    expect(JSON.stringify(held.body)).not.toContain(CONFIG.checksumKey);
    const call = sent[sent.length - 1].body;
    expect(call).toMatchObject({ amount: 350_000, returnUrl: expect.stringMatching(/\/bookings$/) });
    expect(Number(call.expiredAt) * 1000).toBeGreaterThan(before + 14 * 60_000);
    expect(Number(call.expiredAt) * 1000).toBeLessThanOrEqual(Date.now() + 15 * 60_000);
    const order = await prisma.order.findUniqueOrThrow({ where: { id: held.body.orderId } });
    expect(order).toMatchObject({ provider: "payos", testMode: false, providerReference: String(call.orderCode) });
    const mine = (await as("a").get("/api/v1/bookings/mine").expect(200)).body.find((row: { id: string }) => row.id === held.body.bookingId);
    expect(mine).toMatchObject({ status: "PENDING_PAYMENT", paymentReference: String(call.orderCode) });
    expect(mine).not.toHaveProperty("paymentInstruction");
    // PAY-06: there is no simulated-payment endpoint any more.
    await as("a").post("/api/v1/payments/test/complete").send({ reference: order.providerReference, outcome: "PAID" }).expect(404);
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
      for (let attempt = 0; attempt < 40 && !cancelled.includes(code); attempt += 1) await new Promise((resolve) => setTimeout(resolve, 100));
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

  // ---- the shared machinery (reconciliation, manual refunds, atomic apply, races), moved here from the removed SePay suite (PAY-06) ----

  describe("manual refunds, reconciliation and races", () => {
    const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    const codeOf = async (orderId: string) => (await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).providerReference as string;
    const unappliedOf = (orderId: string) => prisma.paymentEvent.findMany({ where: { orderId, unappliedReason: { not: null } }, orderBy: { receivedAt: "asc" } });
    // A payment body that can be sent more than once (the same bytes, as payOS retries do).
    const payment = (orderCode: string, name: string, over: Record<string, unknown> = {}) => {
      const paymentLinkId = `po-${stamp}-${name}`;
      linkIds.push(`payos:${paymentLinkId}:${webhookData().reference}`);
      const body = signed(webhookData({ orderCode: Number(orderCode), paymentLinkId, ...over }));
      return { body, send: () => hook(body), eventId: `payos:${paymentLinkId}:${webhookData().reference}` };
    };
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

    it("tells the learner and the admin about late money, and the admin records the manual refund once, audited", async () => {
      const held = await heldAt(13);
      await prisma.order.update({ where: { id: held.orderId }, data: { expiresAt: new Date(Date.now() - 1000) } });
      await paymentsService.sweep();
      await pay(await codeOf(held.orderId)).expect(200);
      expect((await as("a").get("/api/v1/notifications").expect(200)).body.items[0].title).toBe("Khoản chuyển khoản sẽ được hoàn lại");
      expect((await as("admin").get("/api/v1/notifications").expect(200)).body.items[0]).toMatchObject({ title: "Cần hoàn tiền thủ công", href: "/admin/payments" });
      await as("a").post(`/api/v1/admin/payments/${held.orderId}/manual-refund-done`).send({}).expect(403);
      const done = await as("admin").post(`/api/v1/admin/payments/${held.orderId}/manual-refund-done`).send({}).expect(200);
      const again = await as("admin").post(`/api/v1/admin/payments/${held.orderId}/manual-refund-done`).send({}).expect(200);
      expect(again.body.manualRefundDoneAt).toBe(done.body.manualRefundDoneAt);
      const overview = (await as("admin").get("/api/v1/admin/payments").expect(200)).body;
      expect(overview.orders.find((row: { id: string }) => row.id === held.orderId)).toMatchObject({ status: "REFUNDED", manualRefundDueAt: expect.any(String), manualRefundDoneAt: done.body.manualRefundDoneAt });
      expect((await prisma.order.findUniqueOrThrow({ where: { id: held.orderId } })).manualRefundDoneById).toBe(ids.admin);
      expect(await prisma.auditLog.count({ where: { actorId: ids.admin, action: "payment.manual_refund_done", targetId: held.orderId } })).toBe(1);
      await as("admin").post("/api/v1/admin/payments/0190b0a0-0000-7000-8000-000000000000/manual-refund-done").send({}).expect(404);
    });

    it("marks a refunded cancellation for a manual refund too, and refuses an order that needs none", async () => {
      const far = slots.find((slot, index) => (new Date(slot.startsAt).getTime() - Date.now()) / 3_600_000 > 30 && index > 12 && index < slots.length - 24) as { startsAt: string };
      const held = await book(far.startsAt).expect(201);
      await pay(await codeOf(held.body.orderId)).expect(200);
      expect((await as("a").post(`/api/v1/bookings/${held.body.bookingId}/cancel`).send({ reason: "Bận" }).expect(200)).body).toMatchObject({ refund: "FULL", refundManual: true });
      const order = await prisma.order.findUniqueOrThrow({ where: { id: held.body.orderId } });
      expect(order.status).toBe("REFUNDED");
      expect(order.manualRefundDueAt).not.toBeNull();
      expect((await ledgerOf(held.body.orderId)).reduce((sum, row) => sum + row.amountVnd, 0)).toBe(0);

      const paid = await prisma.order.findFirstOrThrow({ where: { tutorProfileId: profileId, status: "PAID" } });
      await as("admin").post(`/api/v1/admin/payments/${paid.id}/manual-refund-done`).send({}).expect(404);
    });

    it("lets an admin resolve a kept payment once, audited, and only a kept one", async () => {
      const held = await heldAt(14);
      const code = await codeOf(held.orderId);
      await pay(code).expect(200);
      await pay(code).expect(200);
      const items = await unappliedOf(held.orderId);
      expect(items.map((item) => item.unappliedReason)).toEqual(["ALREADY_SETTLED"]);
      expect((await as("admin").get("/api/v1/notifications").expect(200)).body.items[0].title).toBe("Có khoản chuyển khoản cần xử lý");
      expect((await as("a").get("/api/v1/notifications").expect(200)).body.items[0].title).toBe("Khoản chuyển khoản của bạn chưa được ghi nhận");
      await as("a").post(`/api/v1/admin/payments/events/${items[0].id}/resolve`).send({}).expect(403);
      await as("admin").post("/api/v1/admin/payments/events/0190b0a0-0000-7000-8000-000000000000/resolve").send({}).expect(404);
      const first = await as("admin").post(`/api/v1/admin/payments/events/${items[0].id}/resolve`).send({}).expect(200);
      const again = await as("admin").post(`/api/v1/admin/payments/events/${items[0].id}/resolve`).send({}).expect(200);
      expect(again.body.resolvedAt).toBe(first.body.resolvedAt);
      expect(await prisma.auditLog.count({ where: { actorId: ids.admin, action: "payment.unapplied_resolved", targetId: items[0].id } })).toBe(1);
      expect((await prisma.paymentEvent.findUniqueOrThrow({ where: { id: items[0].id } })).resolvedById).toBe(ids.admin);
      const applied = await prisma.paymentEvent.findFirstOrThrow({ where: { orderId: held.orderId, unappliedReason: null } });
      await as("admin").post(`/api/v1/admin/payments/events/${applied.id}/resolve`).send({}).expect(404);
    });

    it("keeps a payment whose amount it cannot read, and the right payment afterwards still confirms the order", async () => {
      const held = await heldAt(15);
      const code = await codeOf(held.orderId);
      await pay(code, { amount: "lots" }).expect(200);
      const kept = await prisma.paymentEvent.findFirstOrThrow({ where: { provider: "payos", eventId: linkIds[linkIds.length - 1] } });
      expect(kept.unappliedReason).toBe("UNREADABLE");
      expect((await prisma.order.findUniqueOrThrow({ where: { id: held.orderId } })).status).toBe("PENDING");
      await pay(code).expect(200);
      expect((await prisma.order.findUniqueOrThrow({ where: { id: held.orderId } })).status).toBe("PAID");
    });

    it("applies two simultaneous payments for one order once, and keeps the other for an admin", async () => {
      const held = await heldAt(16);
      const code = await codeOf(held.orderId);
      const first = payment(code, "race-a");
      const second = payment(code, "race-b");
      const results = (await whileLocked(held.orderId, [() => first.send().then((r) => r), () => second.send().then((r) => r)])) as { status: number }[];
      expect(results.map((response) => response.status)).toEqual([200, 200]);
      expect((await prisma.order.findUniqueOrThrow({ where: { id: held.orderId } })).status).toBe("PAID");
      expect((await prisma.booking.findUniqueOrThrow({ where: { id: held.bookingId } })).status).toBe("CONFIRMED");
      expect(await ledgerOf(held.orderId)).toHaveLength(3);
      // One payment was applied, the other kept for an admin: whichever got the order first.
      const kept = await unappliedOf(held.orderId);
      expect(kept.map((item) => item.unappliedReason)).toEqual(["ALREADY_SETTLED"]);
      const applied = await prisma.paymentEvent.findMany({ where: { orderId: held.orderId, unappliedReason: null } });
      expect([...applied.map((event) => event.eventId), ...kept.map((item) => item.eventId)].sort()).toEqual([first.eventId, second.eventId].sort());
    });

    it("rolls the event back when applying fails, so payOS's retry applies it once", async () => {
      const held = await heldAt(17);
      const attempt = payment(await codeOf(held.orderId), "rollback");
      const service = paymentsService as unknown as { rowsFor: (...args: unknown[]) => unknown };
      const real = service.rowsFor;
      service.rowsFor = () => {
        throw new Error("simulated failure while applying");
      };
      try {
        expect((await attempt.send()).status).toBe(500);
      } finally {
        service.rowsFor = real;
      }
      expect(await prisma.paymentEvent.count({ where: { provider: "payos", eventId: attempt.eventId } })).toBe(0);
      expect((await prisma.order.findUniqueOrThrow({ where: { id: held.orderId } })).status).toBe("PENDING");
      expect((await attempt.send().expect(200)).body).toEqual({ success: true });
      expect((await prisma.order.findUniqueOrThrow({ where: { id: held.orderId } })).status).toBe("PAID");
      expect(await ledgerOf(held.orderId)).toHaveLength(3);
      // A true duplicate is still a success and changes nothing.
      expect((await attempt.send().expect(200)).body).toEqual({ success: true });
      expect(await ledgerOf(held.orderId)).toHaveLength(3);
      expect(await prisma.paymentEvent.count({ where: { provider: "payos", eventId: attempt.eventId } })).toBe(1);
    });

    it("never loses a payment that races a cancellation, in either order", async () => {
      // Cancelled long before the money: it is taken in and marked for return.
      const early = await heldAt(18);
      expect((await as("a").post(`/api/v1/bookings/${early.bookingId}/cancel`).send({}).expect(200)).body).toMatchObject({ refund: "NONE", refundManual: false });
      await pay(await codeOf(early.orderId)).expect(200);
      await expectReturnedByHand(early);

      // The payment lands between the learner's cancel reading the hold and writing the cancellation (done here, inside the
      // held lock, exactly as the webhook does it). The cancel finds the lesson paid and confirmed and gives the full
      // refund, however close the lesson is: they cancelled an unpaid hold.
      const paidFirst = await heldAt(19);
      const soon = new Date(Date.now() + 3 * 3_600_000);
      await prisma.booking.update({ where: { id: paidFirst.bookingId }, data: { startsAt: soon, endsAt: new Date(soon.getTime() + 3_600_000) } });
      const [cancelled] = (await whileLocked(paidFirst.orderId, [() => as("a").post(`/api/v1/bookings/${paidFirst.bookingId}/cancel`).send({}).then((r) => r)], async (tx) => {
        const order = await tx.order.update({ where: { id: paidFirst.orderId }, data: { status: "PAID", paidAt: new Date() } });
        await tx.booking.update({ where: { id: paidFirst.bookingId }, data: { status: "CONFIRMED" } });
        await tx.ledgerEntry.createMany({ data: paymentRows(splitAmount(order.amountVnd, order.commissionBps)).map((row) => ({ orderId: order.id, account: row.account, type: row.type, amountVnd: row.amountVnd, tutorProfileId: order.tutorProfileId, testMode: false })) });
      })) as { status: number; body: unknown }[];
      expect(cancelled).toMatchObject({ status: 200, body: { refund: "FULL", refundManual: true } });
      await expectReturnedByHand(paidFirst);

      // A real payment and a real cancel at the same moment: whoever gets the order first, the end is the same.
      const together = await heldAt(20);
      const code = await codeOf(together.orderId);
      await whileLocked(together.orderId, [() => as("a").post(`/api/v1/bookings/${together.bookingId}/cancel`).send({}).then((r) => r), () => pay(code).then((r) => r)]);
      await expectReturnedByHand(together);
    });

    it("answers the webhook even when a notification fails after the commit", async () => {
      const held = await heldAt(21);
      await prisma.order.update({ where: { id: held.orderId }, data: { expiresAt: new Date(Date.now() - 1000) } });
      await paymentsService.sweep();
      const service = paymentsService as unknown as { notifyAdmins: (...args: unknown[]) => Promise<unknown> };
      const real = service.notifyAdmins;
      service.notifyAdmins = () => Promise.reject(new Error("notification store down"));
      try {
        expect((await pay(await codeOf(held.orderId)).expect(200)).body).toEqual({ success: true });
      } finally {
        service.notifyAdmins = real;
      }
      // The reversal was part of the payment's own transaction, so the order is already marked for return.
      expect(await prisma.order.findUniqueOrThrow({ where: { id: held.orderId } })).toMatchObject({ status: "REFUNDED", manualRefundDueAt: expect.any(Date), refundPendingAt: null });
      expect(await ledgerOf(held.orderId)).toHaveLength(6);
    });

    it("refunds a disputed lesson by hand, and says so to a cancelling learner even if the server now runs another provider", async () => {
      const held = await heldAt(22);
      await pay(await codeOf(held.orderId)).expect(200);
      const endsAt = new Date(Date.now() - 3_600_000);
      await prisma.booking.update({ where: { id: held.bookingId }, data: { startsAt: new Date(endsAt.getTime() - 3_600_000), endsAt } });
      await as("a").post(`/api/v1/bookings/${held.bookingId}/dispute`).send({ reason: "TUTOR_NO_SHOW" }).expect(201);
      const dispute = await prisma.dispute.findUniqueOrThrow({ where: { bookingId: held.bookingId } });
      await as("admin").post(`/api/v1/admin/disputes/${dispute.id}/resolve`).send({ decision: "REFUND", note: "Tutor vắng mặt." }).expect(200);
      expect(await prisma.order.findUniqueOrThrow({ where: { id: held.orderId } })).toMatchObject({ status: "REFUNDED", manualRefundDueAt: expect.any(Date), manualRefundDoneAt: null });
      const overview = (await as("admin").get("/api/v1/admin/payments").expect(200)).body;
      expect(overview.orders.find((order: { id: string }) => order.id === held.orderId)).toMatchObject({ manualRefundDueAt: expect.any(String), manualRefundDoneAt: null });

      // PAY-07: the learner is told the money is owed, not sent; the admin sees who to pay; done is announced once.
      const learnerNotes = async () => (await as("a").get("/api/v1/notifications").expect(200)).body.items as { kind: string; title: string; body: string }[];
      expect((await learnerNotes()).find((note) => note.kind === "dispute.resolved")).toMatchObject({ title: "Khiếu nại được chấp nhận: bạn sẽ được hoàn tiền", body: expect.stringContaining("sẽ chuyển khoản hoàn lại") });
      const mineOf = async () => (await as("a").get("/api/v1/bookings/mine").expect(200)).body.find((row: { id: string }) => row.id === held.bookingId);
      expect((await mineOf()).order).toMatchObject({ status: "REFUNDED", refundPending: true, refundDoneAt: null });
      expect(overview.orders.find((order: { id: string }) => order.id === held.orderId)).toMatchObject({ learner: { email: emails.a }, booking: { tutor: { displayName: null } } });
      await as("a").get("/api/v1/admin/payments").expect(403);
      const sentBefore = (await learnerNotes()).filter((note) => note.kind === "payment.refund_sent").length;
      const done = await as("admin").post(`/api/v1/admin/payments/${held.orderId}/manual-refund-done`).send({}).expect(200);
      await as("admin").post(`/api/v1/admin/payments/${held.orderId}/manual-refund-done`).send({}).expect(200);
      const sent = (await learnerNotes()).filter((note) => note.kind === "payment.refund_sent");
      expect(sent).toHaveLength(sentBefore + 1);
      expect(sent[0].body).toContain("350.000");
      expect((await mineOf()).order).toMatchObject({ refundPending: false, refundDoneAt: done.body.manualRefundDoneAt });

      const other = await heldAt(23);
      await pay(await codeOf(other.orderId)).expect(200);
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

    it("keeps an owed refund in the admin list however old, still finds the learner when the booking is gone, and tells them once it is sent", async () => {
      const held = await heldAt(24);
      await prisma.order.update({ where: { id: held.orderId }, data: { expiresAt: new Date(Date.now() - 1000) } });
      await paymentsService.sweep();
      await pay(await codeOf(held.orderId)).expect(200);
      expect(await prisma.order.findUniqueOrThrow({ where: { id: held.orderId } })).toMatchObject({ status: "REFUNDED", manualRefundDueAt: expect.any(Date), manualRefundDoneAt: null });
      // Older than everything, with 51 newer orders after it; its lesson is removed.
      await prisma.order.update({ where: { id: held.orderId }, data: { createdAt: new Date("2000-01-01T00:00:00Z") } });
      await prisma.booking.delete({ where: { id: held.bookingId } });
      await prisma.order.createMany({ data: Array.from({ length: 51 }, () => ({ amountVnd: 1000, commissionBps: 2000, commissionVnd: 200, tutorEarningVnd: 800, status: "EXPIRED" as const, provider: "filler", expiresAt: new Date() })) });
      try {
        const overview = (await as("admin").get("/api/v1/admin/payments").expect(200)).body;
        expect(overview.orders.find((order: { id: string }) => order.id === held.orderId)).toMatchObject({ learner: { email: emails.a }, booking: null, manualRefundDoneAt: null });
        await as("a").post(`/api/v1/admin/payments/${held.orderId}/manual-refund-done`).send({}).expect(403);
        await as("admin").post(`/api/v1/admin/payments/${held.orderId}/manual-refund-done`).send({}).expect(200);
        const sent = ((await as("a").get("/api/v1/notifications").expect(200)).body.items as { kind: string; title: string }[]).filter((note) => note.kind === "payment.refund_sent");
        expect(sent[0].title).toBe("Đã hoàn tiền buổi học");
      } finally {
        await prisma.order.deleteMany({ where: { provider: "filler" } });
      }
    });

    it("words a cancellation's refund as owed to the learner, and tells the tutor the learner will be refunded", async () => {
      const byTutor = await heldAt(25);
      await pay(await codeOf(byTutor.orderId)).expect(200);
      await as("tutor").post(`/api/v1/bookings/${byTutor.bookingId}/cancel`).send({}).expect(200);
      const learnerNote = ((await as("a").get("/api/v1/notifications").expect(200)).body.items as { kind: string; body: string }[]).find((note) => note.kind === "booking.cancelled");
      expect(learnerNote?.body).toContain("sẽ được hoàn tiền");
      expect(learnerNote?.body).not.toContain("học viên");

      const byLearner = await heldAt(26);
      await pay(await codeOf(byLearner.orderId)).expect(200);
      await as("a").post(`/api/v1/bookings/${byLearner.bookingId}/cancel`).send({}).expect(200);
      const tutorNote = ((await as("tutor").get("/api/v1/notifications").expect(200)).body.items as { kind: string; body: string }[]).find((note) => note.kind === "booking.cancelled");
      expect(tutorNote?.body).toContain("học viên sẽ được hoàn tiền");
    });
  });
});
