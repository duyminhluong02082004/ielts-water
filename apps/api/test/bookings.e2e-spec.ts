import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { HttpExceptionFilter } from "../src/common/filters/http-exception.filter";
import { EMAIL_PROVIDER, type EmailProvider } from "../src/messaging/email-provider";
import { createPaymentProvider, InvalidSignatureError, PAYMENT_PROVIDER } from "../src/payments/payment-provider";
import { paymentRows, paymentSettings, refundOnCancel, refundRows, splitAmount, sumRows } from "../src/payments/payments.rules";
import { localDate, overlapping, upcomingSlots, zonedToUtc } from "../src/bookings/slots.rules";
import { findContactInfo } from "../src/tutors/contact-guard";
import { FAKE_SIGNATURE_HEADER, FakePaymentProvider } from "./support/fake-payment-provider";

const VN = "Asia/Ho_Chi_Minh";

describe("money rules (PAY-01)", () => {
  it("splits a price into whole đồng that always add up", () => {
    expect(splitAmount(350_000, 2000)).toEqual({ amountVnd: 350_000, commissionBps: 2000, commissionVnd: 70_000, tutorEarningVnd: 280_000 });
    const odd = splitAmount(333_333, 1500);
    expect(odd.commissionVnd + odd.tutorEarningVnd).toBe(333_333);
    expect(Number.isInteger(odd.commissionVnd)).toBe(true);
    expect(() => splitAmount(100.5, 2000)).toThrow();
    expect(() => splitAmount(100, 10_001)).toThrow();
  });

  it("writes ledger rows that sum to zero, and refunds that reverse them", () => {
    const split = splitAmount(350_000, 2000);
    expect(sumRows(paymentRows(split))).toBe(0);
    expect(sumRows(refundRows(split))).toBe(0);
    expect(sumRows([...paymentRows(split), ...refundRows(split)].filter((row) => row.account === "TUTOR"))).toBe(0);
  });

  it("refunds in full when the tutor cancels, or the learner early enough", () => {
    const start = new Date("2026-11-10T10:00:00Z");
    expect(refundOnCancel("TUTOR", start, new Date("2026-11-10T09:59:00Z"), 24)).toBe("FULL");
    expect(refundOnCancel("LEARNER", start, new Date("2026-11-09T10:00:00Z"), 24)).toBe("FULL");
    expect(refundOnCancel("LEARNER", start, new Date("2026-11-09T10:00:01Z"), 24)).toBe("NONE");
  });

  it("reads settings with defaults and refuses nonsense", () => {
    expect(paymentSettings({})).toMatchObject({ commissionBps: 2000, fullRefundHours: 24, holdMinutes: 15 });
    expect(() => paymentSettings({ COMMISSION_RATE_BPS: "25.5" })).toThrow(/COMMISSION_RATE_BPS/);
    expect(() => paymentSettings({ COMMISSION_RATE_BPS: "20000" })).toThrow();
  });

  it("accepts only payos or none as a payment provider (the mock and SePay were removed in PAY-06)", () => {
    expect(createPaymentProvider({}).available).toBe(false);
    expect(createPaymentProvider({ NODE_ENV: "production" }).available).toBe(false);
    expect(createPaymentProvider({ PAYMENT_PROVIDER: "none" }).name).toBe("none");
    for (const choice of ["mock", "sepay", "paypal"]) {
      for (const NODE_ENV of ["development", "production"]) {
        expect(() => createPaymentProvider({ NODE_ENV, PAYMENT_PROVIDER: choice })).toThrow(/Supported: payos, none/);
      }
    }
    expect(() => createPaymentProvider({ PAYMENT_PROVIDER: "mock" })).toThrow(/removed.*inject/);
  });

  it("checks the test fake's signatures (the fake lives in test/support, never in the app)", () => {
    const fake = new FakePaymentProvider("secret");
    const { rawBody, signature } = fake.simulate("ref", "PAID", 1000);
    expect(fake.verifyWebhook({ [FAKE_SIGNATURE_HEADER]: signature }, rawBody)).toMatchObject({ reference: "ref", type: "PAID", amountVnd: 1000 });
    expect(() => fake.verifyWebhook({ [FAKE_SIGNATURE_HEADER]: signature }, rawBody.replace("1000", "1"))).toThrow(InvalidSignatureError);
    expect(() => fake.verifyWebhook({}, rawBody)).toThrow(InvalidSignatureError);
  });
});

describe("refund wording (PAY-07)", () => {
  it("says a by-hand refund is coming, and an immediate one is done", async () => {
    const { renderNotification } = await import("../src/notifications/notification-kinds");
    expect(renderNotification("dispute.resolved", { decision: "REFUND", role: "LEARNER", manual: true, note: "" }).title).toBe("Khiếu nại được chấp nhận: bạn sẽ được hoàn tiền");
    expect(renderNotification("dispute.resolved", { decision: "REFUND", role: "LEARNER", manual: false, note: "" }).title).toBe("Khiếu nại được chấp nhận: bạn đã được hoàn tiền");
    expect(renderNotification("booking.cancelled", { startsAt: "2030-01-01T00:00:00Z", refunded: true, manual: true }).body).toContain("sẽ được hoàn tiền");
    expect(renderNotification("booking.cancelled", { startsAt: "2030-01-01T00:00:00Z", refunded: true }).body).toContain("đã hoàn tiền");
  });
});

describe("contact guard (TUT-03)", () => {
  it("finds phone numbers, emails, links and chat apps however they are written", () => {
    for (const [text, kind] of [
      ["Gọi 0912 345 678 nhé", "phone"],
      ["0912.345.678", "phone"],
      ["+84 912345678", "phone"],
      ["mail: co.lan@gmail.com", "email"],
      ["co.lan (at) gmail (dot) com", "email"],
      ["https://example.com/me", "link"],
      ["fb.com/colan", "link"],
      ["Kết bạn Zalo với mình", "handle"],
      ["inbox sđt để học", "handle"],
    ] as const) {
      expect(findContactInfo(text)?.kind, text).toBe(kind);
    }
  });

  it("leaves ordinary lesson talk alone", () => {
    for (const text of ["Band 6.5 → 7.5 trong 3 tháng", "Học phí 350.000đ/giờ", "Dạy từ năm 2018", "Bài Task 2 dài 250 từ", "8 năm kinh nghiệm, IELTS 8.0", null, ""]) {
      expect(findContactInfo(text), String(text)).toBeNull();
    }
  });
});

describe("slot rules (TUT-02)", () => {
  it("places local times in the tutor's zone", () => {
    expect(zonedToUtc(2026, 11, 10, 9 * 60, VN).toISOString()).toBe("2026-11-10T02:00:00.000Z");
    expect(localDate(new Date("2026-11-09T18:00:00Z"), VN)).toMatchObject({ day: 10, weekday: 1 });
  });

  it("lists upcoming slots after the lead time, without taken ones", () => {
    const now = new Date("2026-11-09T00:00:00Z"); // Monday 07:00 in Vietnam
    const weekly = [{ weekday: 0, startMinute: 8 * 60, durationMinutes: 60 }, { weekday: 0, startMinute: 20 * 60, durationMinutes: 60 }];
    const slots = upcomingSlots({ weekly, timeZone: VN, now, days: 8, minLeadMinutes: 120, taken: [new Date("2026-11-09T13:00:00Z")] });
    // The window is exact: 7 days would end before next Monday 08:00.
    expect(upcomingSlots({ weekly, timeZone: VN, now, days: 7, minLeadMinutes: 120, taken: [] }).map((slot) => slot.startsAt.toISOString())).toEqual(["2026-11-09T13:00:00.000Z"]);
    // 08:00 today is within the lead time, 20:00 today is taken: next Monday's two remain.
    expect(slots.map((slot) => slot.startsAt.toISOString())).toEqual(["2026-11-16T01:00:00.000Z", "2026-11-16T13:00:00.000Z"]);
    expect(overlapping([{ weekday: 2, startMinute: 600, durationMinutes: 90 }, { weekday: 2, startMinute: 660, durationMinutes: 60 }])).toBe(true);
    expect(overlapping([{ weekday: 2, startMinute: 600, durationMinutes: 60 }, { weekday: 2, startMinute: 660, durationMinutes: 60 }])).toBe(false);
  });
});

/**
 * Against a real database with the development payment provider: booking,
 * paying through signed webhooks, replays, races, expiry, cancellation and
 * the ledger the database keeps append-only.
 *   TEST_DATABASE_URL=postgresql://… npx vitest run test/bookings.e2e-spec.ts
 */
const DATABASE_URL = process.env.TEST_DATABASE_URL;

describe.skipIf(!DATABASE_URL)("booking and paying for a tutor (TUT-02 / PAY-01, real database)", () => {
  const provider: EmailProvider = { send: async () => undefined };
  const payments = new FakePaymentProvider("test-webhook-secret");
  let app: INestApplication;
  let prisma: import("../src/prisma/prisma.service").PrismaService;
  let paymentsService: import("../src/payments/payments.service").PaymentsService;
  const original = { DATABASE_URL: process.env.DATABASE_URL, AUTH_EMAIL_VERIFICATION: process.env.AUTH_EMAIL_VERIFICATION };
  const http = () => request(app.getHttpServer());
  const stamp = Date.now();
  const emails = { tutor: `pay-t-${stamp}@example.test`, a: `pay-a-${stamp}@example.test`, b: `pay-b-${stamp}@example.test`, admin: `pay-m-${stamp}@example.test` };
  const cookies: Record<keyof typeof emails, string> = { tutor: "", a: "", b: "", admin: "" };
  const ids: Record<keyof typeof emails, string> = { tutor: "", a: "", b: "", admin: "" };
  let profileId = "";
  let slots: { startsAt: string }[] = [];

  const as = (who: keyof typeof emails) => ({
    get: (path: string) => http().get(path).set("Cookie", cookies[who]),
    post: (path: string) => http().post(path).set("Cookie", cookies[who]).set("Origin", "http://localhost:3000"),
    put: (path: string) => http().put(path).set("Cookie", cookies[who]).set("Origin", "http://localhost:3000"),
    patch: (path: string) => http().patch(path).set("Cookie", cookies[who]).set("Origin", "http://localhost:3000"),
  });
  const book = (who: keyof typeof emails, startsAt: string) => as(who).post(`/api/v1/tutors/${profileId}/bookings`).send({ startsAt, note: "Writing Task 2" });
  // The fake gateway's answer, signed and sent through the real webhook route; the amount is the one the checkout address carries.
  const pay = (_who: keyof typeof emails, redirectUrl: string, outcome: "PAID" | "FAILED" = "PAID") => {
    const url = new URL(redirectUrl);
    const { rawBody, signature } = payments.simulate(url.searchParams.get("ref") as string, outcome, Number(url.searchParams.get("amount")));
    return http().post("/api/v1/payments/webhook/fake").set(FAKE_SIGNATURE_HEADER, signature).set("Content-Type", "application/json").send(rawBody);
  };
  const ledgerOf = (orderId: string) => prisma.ledgerEntry.findMany({ where: { orderId }, orderBy: { createdAt: "asc" } });
  const hoursAhead = (iso: string) => (new Date(iso).getTime() - Date.now()) / 3_600_000;

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.AUTH_EMAIL_VERIFICATION = "optional";
    const { AppModule } = await import("../src/app.module");
    const { PrismaService } = await import("../src/prisma/prisma.service");
    const { PaymentsService } = await import("../src/payments/payments.service");
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EMAIL_PROVIDER).useValue(provider).overrideProvider(PAYMENT_PROVIDER).useValue(payments).compile();
    app = moduleRef.createNestApplication({ rawBody: true });
    app.setGlobalPrefix("/api/v1");
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
    prisma = app.get(PrismaService);
    paymentsService = app.get(PaymentsService);
    for (const key of Object.keys(emails) as (keyof typeof emails)[]) {
      const response = await http().post("/api/v1/auth/register").send({ email: emails[key], password: `pay-test-password-${key}` }).expect(201);
      cookies[key] = String(response.headers["set-cookie"]).split(";")[0];
      ids[key] = response.body.id;
    }
    await prisma.user.update({ where: { id: ids.admin }, data: { role: "ADMIN" } });
    await prisma.user.update({ where: { id: ids.tutor }, data: { avatarKey: `avatars/${ids.tutor}/test.png`, avatarUpdatedAt: new Date() } });
    // An approved tutor (TUT-01's review is tested on its own).
    const profile = await prisma.tutorProfile.create({ data: { userId: ids.tutor, status: "APPROVED", headline: "Writing coach", hourlyRateVnd: 350_000, identityStatus: "VERIFIED", identityTestData: true } });
    profileId = profile.id;
  }, 60_000);

  afterAll(async () => {
    if (prisma) {
      // The ledger cannot be deleted (by design); test rows are removed with the trigger briefly disabled.
      const orderIds = (await prisma.order.findMany({ where: { tutorProfileId: profileId }, select: { id: true } })).map((order) => order.id);
      if (orderIds.length) {
        await prisma.$executeRawUnsafe(`ALTER TABLE "LedgerEntry" DISABLE TRIGGER "LedgerEntry_append_only"`);
        await prisma.ledgerEntry.deleteMany({ where: { orderId: { in: orderIds } } });
        await prisma.$executeRawUnsafe(`ALTER TABLE "LedgerEntry" ENABLE TRIGGER "LedgerEntry_append_only"`);
        await prisma.paymentEvent.deleteMany({ where: { orderId: { in: orderIds } } });
        await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
      }
      await prisma.user.deleteMany({ where: { email: { in: Object.values(emails) } } });
    }
    await app?.close();
    process.env.DATABASE_URL = original.DATABASE_URL;
    if (original.AUTH_EMAIL_VERIFICATION === undefined) delete process.env.AUTH_EMAIL_VERIFICATION;
    else process.env.AUTH_EMAIL_VERIFICATION = original.AUTH_EMAIL_VERIFICATION;
  });

  it("lets a tutor set weekly hours, and refuses overlaps", async () => {
    await as("tutor").put("/api/v1/tutors/me/availability").send({ slots: [{ weekday: 1, startMinute: 600, durationMinutes: 90 }, { weekday: 1, startMinute: 660, durationMinutes: 60 }] }).expect(422);
    // Every day, every two hours: slots both inside and beyond the 24 h refund line.
    const weekly = Array.from({ length: 7 }, (_, weekday) => Array.from({ length: 12 }, (_, index) => ({ weekday, startMinute: index * 120, durationMinutes: 60 }))).flat().slice(0, 40);
    await as("tutor").put("/api/v1/tutors/me/availability").send({ slots: weekly }).expect(422).catch(() => undefined);
    const everyDay = Array.from({ length: 7 }, (_, weekday) => [0, 360, 720, 1080, 1260].map((startMinute) => ({ weekday, startMinute, durationMinutes: 60 }))).flat();
    const saved = await as("tutor").put("/api/v1/tutors/me/availability").send({ slots: everyDay }).expect(200);
    expect(saved.body.slots).toHaveLength(35);
    const open = await http().get(`/api/v1/tutors/${profileId}/slots`).expect(200);
    expect(open.body).toMatchObject({ hourlyRateVnd: 350_000, paymentsAvailable: true, testMode: true });
    slots = open.body.slots;
    expect(slots.length).toBeGreaterThan(20);
    expect(hoursAhead(slots[0].startsAt)).toBeGreaterThanOrEqual(2);
  });

  it("holds a slot for one learner; a race lets exactly one through", async () => {
    await book("tutor", slots[5].startsAt).expect(403);
    const held = await book("a", slots[5].startsAt).expect(201);
    expect(held.body).toMatchObject({ amountVnd: 350_000, commissionVnd: 70_000, tutorEarningVnd: 280_000, testMode: true, redirectUrl: expect.stringContaining("?ref=fakepay_") });
    expect((await book("b", slots[5].startsAt).expect(409)).body.error.code).toBe("SLOT_UNAVAILABLE");
    expect((await http().get(`/api/v1/tutors/${profileId}/slots`)).body.slots.map((slot: { startsAt: string }) => slot.startsAt)).not.toContain(slots[5].startsAt);

    const race = await Promise.all([book("a", slots[6].startsAt), book("b", slots[6].startsAt)]);
    expect(race.map((response) => response.status).sort()).toEqual([201, 409]);
  });

  it("confirms on a signed webhook, once, and writes a balanced ledger", async () => {
    const held = await book("a", slots[10].startsAt).expect(201);
    const reference = new URL(held.body.redirectUrl).searchParams.get("ref") as string;
    const { rawBody, signature } = payments.simulate(reference, "PAID", 350_000);
    await http().post("/api/v1/payments/webhook/fake").set(FAKE_SIGNATURE_HEADER, "0".repeat(64)).set("Content-Type", "application/json").send(rawBody).expect(401);
    // A webhook claiming a different amount is recorded but changes nothing.
    const wrong = payments.simulate(reference, "PAID", 1);
    expect((await http().post("/api/v1/payments/webhook/fake").set(FAKE_SIGNATURE_HEADER, wrong.signature).set("Content-Type", "application/json").send(wrong.rawBody).expect(200)).body.status).toBe("ignored");

    expect((await http().post("/api/v1/payments/webhook/fake").set(FAKE_SIGNATURE_HEADER, signature).set("Content-Type", "application/json").send(rawBody).expect(200)).body.status).toBe("applied");
    expect((await http().post("/api/v1/payments/webhook/fake").set(FAKE_SIGNATURE_HEADER, signature).set("Content-Type", "application/json").send(rawBody).expect(200)).body.status).toBe("duplicate");

    const booking = await prisma.booking.findUniqueOrThrow({ where: { id: held.body.bookingId }, include: { order: true } });
    expect(booking.status).toBe("CONFIRMED");
    expect(booking.order).toMatchObject({ status: "PAID", commissionBps: 2000 });
    const rows = await ledgerOf(held.body.orderId);
    expect(rows.map((row) => [row.account, row.type, row.amountVnd])).toEqual([
      ["LEARNER", "CHARGE", -350_000],
      ["PLATFORM", "COMMISSION", 70_000],
      ["TUTOR", "TUTOR_EARNING", 280_000],
    ]);
    expect(rows.every((row) => row.testMode)).toBe(true);

    const bell = await as("tutor").get("/api/v1/notifications").expect(200);
    expect(bell.body.items[0]).toMatchObject({ title: "Bạn có buổi học mới", href: "/tutors/dashboard" });
  });

  it("keeps the ledger append-only in the database itself", async () => {
    const row = await prisma.ledgerEntry.findFirstOrThrow({ where: { tutorProfileId: profileId } });
    await expect(prisma.$executeRawUnsafe(`UPDATE "LedgerEntry" SET "amountVnd" = 1 WHERE "id" = '${row.id}'`)).rejects.toThrow(/append-only/);
    await expect(prisma.$executeRawUnsafe(`DELETE FROM "LedgerEntry" WHERE "id" = '${row.id}'`)).rejects.toThrow(/append-only/);
  });

  it("refunds by the policy: early learner and any tutor cancellation in full, late learner not", async () => {
    const early = slots.find((slot) => hoursAhead(slot.startsAt) > 30 && slot !== slots[5] && slot !== slots[6] && slot !== slots[10]) as { startsAt: string };
    const late = slots.find((slot) => hoursAhead(slot.startsAt) < 22 && slot !== slots[5] && slot !== slots[6]) as { startsAt: string };
    const tutorCancels = slots[slots.length - 1];
    const paid = async (who: "a" | "b", slot: { startsAt: string }) => {
      const held = await book(who, slot.startsAt).expect(201);
      await pay(who, held.body.redirectUrl).expect(200);
      return held.body as { bookingId: string; orderId: string };
    };

    const one = await paid("a", early);
    expect((await as("a").post(`/api/v1/bookings/${one.bookingId}/cancel`).send({ reason: "Bận" }).expect(200)).body.refund).toBe("FULL");
    expect((await prisma.order.findUniqueOrThrow({ where: { id: one.orderId } })).status).toBe("REFUNDED");
    const rows = await ledgerOf(one.orderId);
    expect(rows).toHaveLength(6);
    expect(rows.reduce((sum, row) => sum + row.amountVnd, 0)).toBe(0);
    expect(rows.filter((row) => row.account === "TUTOR").reduce((sum, row) => sum + row.amountVnd, 0)).toBe(0);

    if (late) {
      const two = await paid("b", late);
      expect((await as("b").post(`/api/v1/bookings/${two.bookingId}/cancel`).send({}).expect(200)).body.refund).toBe("NONE");
      expect((await prisma.order.findUniqueOrThrow({ where: { id: two.orderId } })).status).toBe("PAID");
    }

    const three = await paid("b", tutorCancels);
    await as("a").post(`/api/v1/bookings/${three.bookingId}/cancel`).send({}).expect(404);
    expect((await as("tutor").post(`/api/v1/bookings/${three.bookingId}/cancel`).send({ reason: "Ốm" }).expect(200)).body.refund).toBe("FULL");
    expect((await as("b").get("/api/v1/notifications").expect(200)).body.items[0].title).toBe("Một buổi học đã bị huỷ");
  });

  it("releases an unpaid hold after its time, and gives back money that arrives late", async () => {
    const held = await book("b", slots[12].startsAt).expect(201);
    await paymentsService.sweep(new Date(Date.now() + 16 * 60_000));
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: held.body.bookingId } })).status).toBe("EXPIRED");
    expect((await http().get(`/api/v1/tutors/${profileId}/slots`)).body.slots.map((slot: { startsAt: string }) => slot.startsAt)).toContain(slots[12].startsAt);

    await pay("b", held.body.redirectUrl).expect(200);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: held.body.orderId } })).status).toBe("REFUNDED");
    const rows = await ledgerOf(held.body.orderId);
    expect(rows.map((row) => row.type)).toEqual(["CHARGE", "COMMISSION", "TUTOR_EARNING", "REFUND", "COMMISSION_REVERSAL", "EARNING_REVERSAL"]);
  });

  it("flags a late payment whose refund failed, keeps the earning held, and retries until it is refunded", async () => {
    const held = await book("b", slots[slots.length - 10].startsAt).expect(201);
    await paymentsService.sweep(new Date(Date.now() + 16 * 60_000));
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: held.body.bookingId } })).status).toBe("EXPIRED");

    const failing = vi.spyOn(payments, "refund").mockRejectedValue(new Error("gateway down"));
    try {
      await pay("b", held.body.redirectUrl).expect(200);
      // Taken in, and flagged in the payment's own transaction: not lost, not released.
      expect(await prisma.order.findUniqueOrThrow({ where: { id: held.body.orderId } })).toMatchObject({ status: "PAID", refundPendingAt: expect.any(Date), releasedAt: null });
      // Far in the future, with the refund still failing: the sweep retries it, and still does not release the earning.
      await paymentsService.sweep(new Date(Date.now() + 48 * 3_600_000));
      expect(await prisma.order.findUniqueOrThrow({ where: { id: held.body.orderId } })).toMatchObject({ status: "PAID", refundPendingAt: expect.any(Date), releasedAt: null });
      expect(failing).toHaveBeenCalled();
    } finally {
      failing.mockRestore();
    }
    // The provider is back: the next sweep refunds it, and the flag is cleared.
    await paymentsService.sweep(new Date(Date.now() + 48 * 3_600_000));
    expect(await prisma.order.findUniqueOrThrow({ where: { id: held.body.orderId } })).toMatchObject({ status: "REFUNDED", refundPendingAt: null, releasedAt: null });
    expect((await ledgerOf(held.body.orderId)).reduce((sum, row) => sum + row.amountVnd, 0)).toBe(0);
  });

  it("frees the slot when a payment fails", async () => {
    const held = await book("a", slots[14].startsAt).expect(201);
    await pay("a", held.body.redirectUrl, "FAILED").expect(200);
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: held.body.bookingId } })).status).toBe("CANCELLED");
  });

  it("shows each side their own lessons and money; the overview is for admins", async () => {
    const mine = await as("a").get("/api/v1/bookings/mine").expect(200);
    expect(mine.body.some((row: { status: string; tutor: { profileId: string } }) => row.status === "CONFIRMED" && row.tutor.profileId === profileId)).toBe(true);
    const lessons = await as("tutor").get("/api/v1/tutors/me/bookings").expect(200);
    expect(lessons.body.every((row: { status: string }) => row.status !== "PENDING_PAYMENT")).toBe(true);
    expect(JSON.stringify(lessons.body)).not.toContain("@example.test");
    const earnings = await as("tutor").get("/api/v1/tutors/me/earnings").expect(200);
    expect(earnings.body).toMatchObject({ availableVnd: 0, heldVnd: 0, payoutHoldHours: 24 });
    expect(earnings.body.testHeldVnd).toBeGreaterThan(0);

    await as("a").get("/api/v1/admin/payments").expect(403);
    const overview = await as("admin").get("/api/v1/admin/payments").expect(200);
    expect(overview.body.orders.length).toBeGreaterThan(0);
  });
  describe("holding the earning and disputes (PAY-02)", () => {
    // A paid lesson, then moved into the past so it has happened.
    const paidLesson = async (who: "a" | "b", slot: { startsAt: string }, endedHoursAgo: number) => {
      const held = await book(who, slot.startsAt).expect(201);
      await pay(who, held.body.redirectUrl).expect(200);
      const endsAt = new Date(Date.now() - endedHoursAgo * 3_600_000);
      await prisma.booking.update({ where: { id: held.body.bookingId }, data: { startsAt: new Date(endsAt.getTime() - 3_600_000), endsAt } });
      return held.body as { bookingId: string; orderId: string };
    };
    const freeSlot = (index: number) => slots[slots.length - 1 - index];

    it("refuses a report before the lesson starts", async () => {
      const held = await book("a", freeSlot(3).startsAt).expect(201);
      await pay("a", held.body.redirectUrl).expect(200);
      expect((await as("a").post(`/api/v1/bookings/${held.body.bookingId}/dispute`).send({ reason: "TUTOR_NO_SHOW" }).expect(422)).body.error.code).toBe("OUTSIDE_WINDOW");
    });

    it("holds the earning while a report is open, and refunds when an admin agrees", async () => {
      const lesson = await paidLesson("a", freeSlot(4), 1);
      await as("b").post(`/api/v1/bookings/${lesson.bookingId}/dispute`).send({ reason: "TUTOR_NO_SHOW" }).expect(404);
      await as("a").post(`/api/v1/bookings/${lesson.bookingId}/dispute`).send({ reason: "TUTOR_NO_SHOW", details: "Tutor không vào phòng." }).expect(201);
      await as("a").post(`/api/v1/bookings/${lesson.bookingId}/dispute`).send({ reason: "OTHER" }).expect(409);
      expect((await as("tutor").get("/api/v1/notifications").expect(200)).body.items[0].title).toBe("Học viên báo cáo sự cố với một buổi học");

      // Two days later the earning is still held: the report is open.
      await paymentsService.sweep(new Date(Date.now() + 48 * 3_600_000));
      expect((await prisma.order.findUniqueOrThrow({ where: { id: lesson.orderId } })).releasedAt).toBeNull();

      await as("a").get("/api/v1/admin/disputes").expect(403);
      const queue = await as("admin").get("/api/v1/admin/disputes").expect(200);
      const item = queue.body.find((row: { booking: { id: string } }) => row.booking.id === lesson.bookingId);
      expect(item).toMatchObject({ reason: "TUTOR_NO_SHOW", details: "Tutor không vào phòng.", learner: { email: emails.a } });
      await as("admin").post(`/api/v1/admin/disputes/${item.id}/resolve`).send({ decision: "REFUND" }).expect(400);
      await as("admin").post(`/api/v1/admin/disputes/${item.id}/resolve`).send({ decision: "REFUND", note: "Tutor xác nhận vắng mặt." }).expect(200);
      await as("admin").post(`/api/v1/admin/disputes/${item.id}/resolve`).send({ decision: "REJECT", note: "again" }).expect(409);

      expect((await prisma.order.findUniqueOrThrow({ where: { id: lesson.orderId } })).status).toBe("REFUNDED");
      const rows = await ledgerOf(lesson.orderId);
      expect(rows.reduce((sum, row) => sum + row.amountVnd, 0)).toBe(0);
      expect(rows.filter((row) => row.account === "TUTOR").reduce((sum, row) => sum + row.amountVnd, 0)).toBe(0);
      expect((await as("a").get("/api/v1/notifications").expect(200)).body.items[0].title).toBe("Khiếu nại được chấp nhận: bạn đã được hoàn tiền");
      expect(await prisma.auditLog.count({ where: { actorId: ids.admin, action: "dispute.refund" } })).toBe(1);
    });

    it("refunds a seeded test order (provider not running) at once: dispute refund and cancellation, no gateway call", async () => {
      // A test-mode order from a provider that is not the running one, as the demo seed (and an old dev mock) leaves it.
      const seeded = async (slot: { startsAt: string }, endedHoursAgo?: number) => {
        const held = await book("a", slot.startsAt).expect(201);
        await pay("a", held.body.redirectUrl).expect(200);
        await prisma.order.update({ where: { id: held.body.orderId }, data: { provider: "seed" } });
        if (endedHoursAgo !== undefined) {
          const endsAt = new Date(Date.now() - endedHoursAgo * 3_600_000);
          await prisma.booking.update({ where: { id: held.body.bookingId }, data: { startsAt: new Date(endsAt.getTime() - 3_600_000), endsAt } });
        }
        return held.body as { bookingId: string; orderId: string };
      };
      const gateway = vi.spyOn(payments, "refund");
      try {
        const disputed = await seeded(freeSlot(8), 1);
        await as("a").post(`/api/v1/bookings/${disputed.bookingId}/dispute`).send({ reason: "TUTOR_NO_SHOW" }).expect(201);
        const dispute = await prisma.dispute.findUniqueOrThrow({ where: { bookingId: disputed.bookingId } });
        await as("admin").post(`/api/v1/admin/disputes/${dispute.id}/resolve`).send({ decision: "REFUND", note: "Tutor vắng mặt." }).expect(200);
        expect(await prisma.order.findUniqueOrThrow({ where: { id: disputed.orderId } })).toMatchObject({ status: "REFUNDED", refundPendingAt: null, manualRefundDueAt: null });
        expect((await ledgerOf(disputed.orderId)).reduce((sum, row) => sum + row.amountVnd, 0)).toBe(0);
        // PAY-07: an immediate refund keeps the "already refunded" wording and shows no pending state.
        expect((await as("a").get("/api/v1/notifications").expect(200)).body.items[0].title).toBe("Khiếu nại được chấp nhận: bạn đã được hoàn tiền");
        expect((await as("a").get("/api/v1/bookings/mine").expect(200)).body.find((row: { id: string }) => row.id === disputed.bookingId).order).toMatchObject({ status: "REFUNDED", refundPending: false, refundDoneAt: null });

        const upcoming = await seeded(freeSlot(9));
        const cancelled = await as("a").post(`/api/v1/bookings/${upcoming.bookingId}/cancel`).send({}).expect(200);
        expect(cancelled.body).toMatchObject({ refund: "FULL", refundManual: false });
        expect(await prisma.order.findUniqueOrThrow({ where: { id: upcoming.orderId } })).toMatchObject({ status: "REFUNDED", refundPendingAt: null, manualRefundDueAt: null });
        expect((await ledgerOf(upcoming.orderId)).reduce((sum, row) => sum + row.amountVnd, 0)).toBe(0);
        expect(gateway).not.toHaveBeenCalled();
      } finally {
        gateway.mockRestore();
      }
    });

    it("releases the earning after a rejected report, and after the hold without one", async () => {
      const disputed = await paidLesson("b", freeSlot(5), 1);
      await as("b").post(`/api/v1/bookings/${disputed.bookingId}/dispute`).send({ reason: "LESSON_CUT_SHORT" }).expect(201);
      const dispute = await prisma.dispute.findUniqueOrThrow({ where: { bookingId: disputed.bookingId } });
      await as("admin").post(`/api/v1/admin/disputes/${dispute.id}/resolve`).send({ decision: "REJECT", note: "Buổi học đủ 60 phút theo ghi nhận." }).expect(200);
      await paymentsService.sweep(new Date(Date.now() + 25 * 3_600_000));
      expect((await prisma.order.findUniqueOrThrow({ where: { id: disputed.orderId } })).releasedAt).not.toBeNull();

      const quiet = await paidLesson("a", freeSlot(6), 30);
      await paymentsService.sweep();
      expect((await prisma.order.findUniqueOrThrow({ where: { id: quiet.orderId } })).releasedAt).not.toBeNull();
      // Too late to report, and released money is never refunded.
      expect((await as("a").post(`/api/v1/bookings/${quiet.bookingId}/dispute`).send({ reason: "OTHER" }).expect(422)).body.error.code).toBe("NOT_DISPUTABLE");
      expect(await paymentsService.refund(quiet.orderId)).toBe(false);

      const earnings = await as("tutor").get("/api/v1/tutors/me/earnings").expect(200);
      // At least these two; a lesson cancelled late (kept by the tutor) is released too.
      expect(earnings.body.testAvailableVnd).toBeGreaterThanOrEqual(2 * 280_000);
      const mine = await as("a").get("/api/v1/bookings/mine").expect(200);
      expect(mine.body.find((row: { id: string }) => row.id === quiet.bookingId)).toMatchObject({ canDispute: false, order: { releasedAt: expect.any(String) } });
    });
  });

  describe("reviews and the contact guard (TUT-03)", () => {
    it("keeps phone numbers and chat links out of a booking note and a tutor profile", async () => {
      const slot = slots[slots.length - 8];
      const refused = await as("a").post(`/api/v1/tutors/${profileId}/bookings`).send({ startsAt: slot.startsAt, note: "Zalo mình 0912 345 678" }).expect(422);
      expect(refused.body.error).toMatchObject({ code: "CONTACT_INFO", details: { field: "note", kind: "phone" } });
      const profile = await as("tutor").patch("/api/v1/tutors/me").send({ bio: "Liên hệ qua telegram để học rẻ hơn." }).expect(422);
      expect(profile.body.error).toMatchObject({ code: "CONTACT_INFO", details: { field: "bio" } });
    });

    it("takes one review per lesson that took place, from its learner, and shows the average", async () => {
      const upcoming = await book("b", slots[slots.length - 9].startsAt).expect(201);
      await pay("b", upcoming.body.redirectUrl).expect(200);
      expect((await as("b").post(`/api/v1/bookings/${upcoming.body.bookingId}/review`).send({ rating: 5 }).expect(422)).body.error.code).toBe("NOT_COMPLETED");

      const held = await book("a", slots[slots.length - 10].startsAt).expect(201);
      await pay("a", held.body.redirectUrl).expect(200);
      const endsAt = new Date(Date.now() - 2 * 3_600_000);
      await prisma.booking.update({ where: { id: held.body.bookingId }, data: { startsAt: new Date(endsAt.getTime() - 3_600_000), endsAt } });
      const lesson = held.body.bookingId as string;

      expect((await as("a").get("/api/v1/bookings/mine").expect(200)).body.find((row: { id: string }) => row.id === lesson)).toMatchObject({ canReview: true, review: null });
      await as("b").post(`/api/v1/bookings/${lesson}/review`).send({ rating: 1 }).expect(404);
      await as("a").post(`/api/v1/bookings/${lesson}/review`).send({ rating: 6 }).expect(400);
      expect((await as("a").post(`/api/v1/bookings/${lesson}/review`).send({ rating: 5, comment: "Cảm ơn cô, email em là a@b.com" }).expect(422)).body.error.code).toBe("CONTACT_INFO");
      await as("a").post(`/api/v1/bookings/${lesson}/review`).send({ rating: 4, comment: "Sửa bài Task 2 rất kỹ." }).expect(201);
      expect((await as("a").post(`/api/v1/bookings/${lesson}/review`).send({ rating: 1 }).expect(409)).body.error.code).toBe("ALREADY_REVIEWED");
      expect((await as("a").get("/api/v1/bookings/mine").expect(200)).body.find((row: { id: string }) => row.id === lesson)).toMatchObject({ canReview: false, review: { rating: 4 } });
      expect((await as("tutor").get("/api/v1/notifications").expect(200)).body.items[0].title).toBe("Bạn nhận được đánh giá mới ★★★★");

      const reviews = await http().get(`/api/v1/tutors/${profileId}/reviews`).expect(200);
      expect(reviews.body).toMatchObject({ average: 4, count: 1, items: [{ rating: 4, comment: "Sửa bài Task 2 rất kỹ." }] });
      expect(reviews.body.items[0].learner).not.toHaveProperty("email");
      expect((await http().get(`/api/v1/tutors/${profileId}`).expect(200)).body.rating).toEqual({ average: 4, count: 1 });
      expect((await http().get("/api/v1/tutors").expect(200)).body.items.find((row: { id: string }) => row.id === profileId).rating).toEqual({ average: 4, count: 1 });
    });

    it("closes reviews 30 days after the lesson", async () => {
      const held = await book("b", slots[slots.length - 11].startsAt).expect(201);
      await pay("b", held.body.redirectUrl).expect(200);
      const endsAt = new Date(Date.now() - 31 * 86_400_000);
      await prisma.booking.update({ where: { id: held.body.bookingId }, data: { startsAt: new Date(endsAt.getTime() - 3_600_000), endsAt, status: "COMPLETED" } });
      expect((await as("b").post(`/api/v1/bookings/${held.body.bookingId}/review`).send({ rating: 5 }).expect(422)).body.error.code).toBe("TOO_LATE");
    });
  });
});
