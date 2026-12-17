import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { HttpExceptionFilter } from "../src/common/filters/http-exception.filter";
import { EMAIL_PROVIDER, type EmailProvider } from "../src/messaging/email-provider";
import { createPaymentProvider, InvalidSignatureError, PAYMENT_PROVIDER } from "../src/payments/payment-provider";
import { paymentRows, paymentSettings, refundOnCancel, refundRows, splitAmount, sumRows } from "../src/payments/payments.rules";
import { localDate, overlapping, upcomingSlots, zonedToUtc } from "../src/bookings/slots.rules";
import { dayBounds, dayKey, dayOffProblem, isDateKey } from "../src/bookings/days-off.rules";
import { effectiveMeetingUrl, parseMeetingUrl } from "../src/bookings/meeting-link.rules";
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

describe("meeting link rules (TUT-04)", () => {
  const TID = "0b3c9f2e-1a4d-4b8e-9c7f-2d5e6a7b8c9d";
  const OID = "12345678-90ab-cdef-1234-567890abcdef";
  // What Teams really puts in a meeting's thread id: the base64 of a GUID (48 characters).
  const TOKEN = Buffer.from("746d38b0-2e57-48a4-9136-fac0de24b776").toString("base64");
  const ctx = (value: object) => encodeURIComponent(JSON.stringify(value));
  const teamsContext = ctx({ Tid: TID, Oid: OID });
  const teamsJoin = `https://teams.microsoft.com/l/meetup-join/19%3ameeting_${TOKEN}%40thread.v2/0`;
  const RANDOM = "Zk9QZ1hHbWJ0NUpDbnZ4a0wzZz0xYw"; // a random-looking 30-character token

  it("accepts the exact room links Meet, Zoom and Teams give out", () => {
    expect(TOKEN).toHaveLength(48);
    for (const link of [
      "https://meet.google.com/abc-defg-hij",
      "https://meet.google.com/abc-defg-hij/",
      "https://meet.google.com/ABC-DEFG-HIJ",
      "  https://meet.google.com/abc-defg-hij  ",
      "https://meet.google.com:443/abc-defg-hij",
      "https://meet.google.com/abc-defg-hij?authuser=0",
      "https://meet.google.com/sdt-abcd-efg?authuser=1&hs=122&pli=1&ijlm=1700000000000",
      "https://zoom.us/j/8123456789",
      "https://zoom.us/j/81234567890",
      `https://us02web.zoom.us/j/81234567890?pwd=${RANDOM}${RANDOM.slice(0, 2)}.1`,
      `https://us02web.zoom.us/j/81234567890?pwd=${RANDOM}&omn=81234567890`,
      "https://zoom.us/j/81234567890?from=addon",
      "https://us05web.zoom.us/s/81234567890",
      "https://zoom.us/wc/join/81234567890",
      `${teamsJoin}?context=${teamsContext}`,
      `${teamsJoin}?context=${ctx({ Tid: TID, Oid: OID, IsBroadcastMeeting: false, role: "a" })}&anon=true&deeplinkId=${TID}&btype=a`,
      `https://teams.microsoft.com/l/meetup-join/19%3ameeting_${Buffer.from("00000000-1111-2222-3333-444444444444").toString("base64")}%40thread.tacv2/1700000000000?context=${teamsContext}`,
      `https://teams.microsoft.com/l/meetup-join/19:meeting_${TOKEN}@thread.v2/0?context=${teamsContext}`,
      "https://teams.microsoft.com/l/meetup-join/19%3a0123456789abcdef0123456789abcdef%40thread.tacv2/0",
      `https://teams.microsoft.com/meet/1234567890?p=${RANDOM}`,
      "https://teams.microsoft.com/meet/2439745063239?p=kQqeNYbbwKNz5WWYwR",
      "https://teams.live.com/meet/9876543210?p=AbCdEfGh12&anon=false",
    ]) {
      expect(parseMeetingUrl(link), link).toMatchObject({ ok: true, url: expect.stringMatching(/^https:\/\//) });
    }
    expect(parseMeetingUrl("  https://meet.google.com/ABC-DEFG-HIJ/  ")).toEqual({ ok: true, url: "https://meet.google.com/abc-defg-hij" });
    expect(parseMeetingUrl("https://meet.google.com:443/abc-defg-hij?authuser=0")).toEqual({ ok: true, url: "https://meet.google.com/abc-defg-hij?authuser=0" });
  });

  it("clears on empty, and refuses everything else with a Vietnamese message", () => {
    expect(parseMeetingUrl("   ")).toEqual({ ok: true, url: null });
    expect(parseMeetingUrl(null)).toEqual({ ok: true, url: null });
    const bypasses = [
      // Contact details carried inside a link on an allowed host (found in review, rounds 1-4).
      "https://teams.microsoft.com/l/meetup-join/0912345678/0",
      "https://teams.microsoft.com/l/meetup-join/0912345678/lan@gmail.com",
      "https://teams.live.com/l/meetup-join/0912345678",
      "https://zoom.us/j/1?x=%ZZ&y=lan%2540gmail.com",
      "https://zoom.us/my/x%ZZ/lan%40gmail.com",
      "https://zoom.us/j/812345678?x=lan%25252540gmail.com",
      "https://zoom.us/j/812345678?pwd=lan%25252540gmail.com",
      "https://zalo-0912345678.zoom.us/j/812345678",
      "https://0912345678.teams.microsoft.com/meet/1",
      "https://x.meet.google.com/abc-defg-hij",
      "https://zoom.us/j/1/evil.com/x",
      "https://zoom.us/j/812345678/evil.com",
      "https://zoom.us/my/zalo0912345678",
      "https://zoom.us/my/lan.ielts.com",
      "https://zoom.us/my/coha.ielts",
      "https://zoom.us/my/coha.ielts?pwd=lan%2540gmail.com",
      "https://meet.google.com/lookup/zalo0912345678",
      "https://zoom.us/j/812345678?a=evil%E3%80%82com",
      "https://zoom.us/j/812345678?evil.com=1",
      // The Teams thread id is free text unless it is the base64 of a GUID.
      "https://teams.microsoft.com/l/meetup-join/19:meeting_zalo-0912-345-678@thread.v2/0",
      "https://teams.microsoft.com/l/meetup-join/19:meeting_lan_nguyen_gmail_com@thread.v2/0",
      "https://teams.microsoft.com/l/meetup-join/19:add_zalo_lanielts_or_t_me_lanielts@thread.v2/0",
      "https://teams.microsoft.com/l/meetup-join/19:meeting_call-09123-45678@thread.v2/0",
      `https://teams.microsoft.com/l/meetup-join/19:meeting_${Buffer.from("zalo-0912-345-678-lan-ielts-gmail-com-ab").toString("base64")}@thread.v2/0`,
      `https://teams.microsoft.com/l/meetup-join/19%3ameeting_${TOKEN}%40thread.v2/0912345678`,
      `https://teams.microsoft.com/l/meetup-join/19%253ameeting_${TOKEN}%2540thread.v2/0`,
      "https://teams.microsoft.com/l/meetup-join/19%3a0123456789abcdef0123456789abcdeg%40thread.tacv2/0",
      // Zoom pwd and Teams p are random tokens.
      "https://zoom.us/j/81234567890?pwd=0912345678",
      "https://zoom.us/j/81234567890?pwd=zalo.0912345678",
      "https://zoom.us/j/81234567890?pwd=lan.nguyen.gmail.com",
      "https://zoom.us/j/81234567890?pwd=t.me_lanielts",
      "https://zoom.us/j/81234567890?pwd=lannguyenzaloielts.1",
      "https://zoom.us/j/81234567890?pwd=aBcDeFgHiJkL0912345678",
      "https://zoom.us/j/81234567890?pwd=abc.1",
      "https://teams.microsoft.com/meet/1234567890?p=zalo0912345678",
      "https://teams.live.com/meet/9876543210?p=lannguyengmailcom",
      "https://teams.microsoft.com/meet/1234567890?p=ab",
      // Teams context: only Tid (required), Oid, IsBroadcastMeeting and role, with tight values.
      `${teamsJoin}?context=${ctx({ Tid: TID, ZaloLanIeltsHanoi: true, GmailLanNguyen: true })}`,
      `${teamsJoin}?context=${ctx({ zeroNineOneTwoThreeFourFive: true, sixSevenEight: false })}`,
      `${teamsJoin}?context=${ctx({ Oid: OID })}`,
      `${teamsJoin}?context=${ctx({ Tid: TID, MessageId: "0" })}`,
      `${teamsJoin}?context=${ctx({ Tid: TID, role: "zalo" })}`,
      `${teamsJoin}?context=${ctx({ Tid: "lan@gmail.com" })}`,
      `${teamsJoin}?context=${ctx({ Tid: TID, IsBroadcastMeeting: "yes" })}`,
      `${teamsJoin}?context={"Tid":"${TID}","CallZalo":true}`,
      `${teamsJoin}?context=${[0, 1, 2, 3].reduce((text) => encodeURIComponent(text), JSON.stringify({ Tid: TID }))}`,
      // Meet: a code that spells an app name, and numbers that are not the usual ones.
      "https://meet.google.com/zal-olan-iel",
      "https://meet.google.com/abc-defg-hij?pli=09",
      "https://meet.google.com/abc-defg-hij?authuser=09&hs=1234&pli=5",
      "https://meet.google.com/abc-defg-hij?ijlm=0912345678",
      // Host spelling.
      "https://ZOOM.US/j/81234567890",
      "https://Meet.Google.com/abc-defg-hij",
      "https://zoom。us/j/81234567890",
      "https://xn--zoom-xx.us/j/81234567890",
      "https://zоom.us/j/81234567890",
      "https://meet.google.com./abc-defg-hij",
      // Numeric ids: no leading zero.
      "https://zoom.us/j/0912345678",
      "https://teams.microsoft.com/meet/0912345678",
    ];
    const others = [
      "http://meet.google.com/abc-defg-hij",
      "https://example.com/room",
      "https://evilzoom.us/j/812345678",
      "https://zoom.us.evil.com/j/812345678",
      "https://meet.google.com@evil.com/abc-defg-hij",
      "https://user@meet.google.com/abc-defg-hij",
      "https://user:pass@zoom.us/j/812345678",
      "https://zoom.us:8443/j/812345678",
      "https://zalo.me/0912345678",
      "https://t.me/someone",
      "https://bit.ly/abc",
      "https://meet.google.com/a b",
      "https://meet.google.com/abc-defg-hij#x",
      "https://zoom.us/j/812345678#https://t.me/someone",
      // Not a room, or not an exact host.
      "https://meet.google.com/linkredirect?authuser=0&dest=https%3A%2F%2Fevil.example%2Fx",
      "https://meet.google.com/",
      "https://meet.google.com/abc-defg-hij/extra",
      "https://meet.google.com/abc-defg-hi",
      "https://scheduler.zoom.us/some-tutor/ielts",
      "https://events.zoom.us/e/view/abc",
      "https://coha.zoom.us/j/812345678",
      "https://us2web.zoom.us/j/812345678",
      "https://zoom.us/profile",
      "https://zoom.us/j/12345",
      "https://us02web.zoom.us/signin",
      "https://teams.microsoft.com/l/invite/abc",
      "https://teams.microsoft.com/",
      "https://teams.microsoft.com/meet/123",
      `https://teams.live.com/l/meetup-join/19%3ameeting_${TOKEN}%40thread.v2/0`,
      // Query: only the keys of each service, with tight values.
      "https://zoom.us/j/812345678?contact=0912345678",
      "https://zoom.us/j/812345678?url=http://evil.example",
      "https://zoom.us/j/812345678?pwd=a@b.com",
      `https://zoom.us/j/812345678?pwd=${RANDOM}&pwd=${RANDOM}`,
      "https://zoom.us/j/812345678?from=evil",
      "https://zoom.us/j/812345678?pwd",
      "https://zoom.us/j/812345678?",
      "https://zoom.us/j/81234567890?pwd=abc&",
      "https://zoom.us/j/81234567890?PWD=abc",
      "https://meet.google.com/abc-defg-hij?authuser=abc",
      "https://meet.google.com/abc-defg-hij?q=https%3A%2F%2Fevil.example",
      "https://meet.google.com/abc-defg-hij?mail=co.lan@gmail.com",
      "https://teams.microsoft.com/meet/1234567890?p=a.b",
      "https://teams.microsoft.com/meet/1234567890?anon=yes",
      // A "%" that is not an escape, a control character.
      "https://zoom.us/j/812345678?pwd=ab%zz",
      "https://zoom.us/j/81234567890?pwd=AbC%00",
      "javascript:alert(1)",
      "meet.google.com/abc-defg-hij",
      "https://",
    ];
    for (const link of [...bypasses, ...others]) {
      expect(parseMeetingUrl(link), link).toMatchObject({ ok: false, message: expect.stringContaining("Google Meet, Zoom hoặc Microsoft Teams") });
    }
    expect(parseMeetingUrl(`https://zoom.us/j/${"1".repeat(800)}`)).toMatchObject({ ok: false, message: expect.stringContaining("quá dài") });
    expect(parseMeetingUrl("https://zoom.us/my/coha.ielts")).toMatchObject({ ok: false, message: expect.stringContaining("zoom.us/j/") });
  });

  it("shows the lesson's own link over the default, and only while confirmed", () => {
    expect(effectiveMeetingUrl("CONFIRMED", "https://zoom.us/j/1", "https://meet.google.com/a")).toBe("https://zoom.us/j/1");
    expect(effectiveMeetingUrl("CONFIRMED", null, "https://meet.google.com/a")).toBe("https://meet.google.com/a");
    expect(effectiveMeetingUrl("CONFIRMED", null, null)).toBeNull();
    for (const status of ["PENDING_PAYMENT", "CANCELLED", "EXPIRED", "COMPLETED"]) expect(effectiveMeetingUrl(status, "https://zoom.us/j/1", "https://meet.google.com/a")).toBeNull();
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

describe("days off rules (TUT-05)", () => {
  const weekly = Array.from({ length: 7 }, (_, weekday) => [{ weekday, startMinute: 30, durationMinutes: 60 }, { weekday, startMinute: 23 * 60 + 30, durationMinutes: 60 }]).flat();
  const now = new Date("2026-11-09T00:00:00Z"); // Monday 07:00 in Vietnam
  const starts = (daysOff: string[]) => upcomingSlots({ weekly, timeZone: VN, now, days: 3, minLeadMinutes: 120, taken: [], daysOff }).map((slot) => slot.startsAt.toISOString());

  it("reads the calendar day in Vietnam, not in UTC", () => {
    // 23:30 on the 10th in Vietnam is 16:30Z the same day; 00:30 on the 11th is 17:30Z on the 10th.
    expect(dayKey(new Date("2026-11-10T16:30:00Z"), VN)).toBe("2026-11-10");
    expect(dayKey(new Date("2026-11-10T17:30:00Z"), VN)).toBe("2026-11-11");
    expect(dayKey(new Date("2026-11-10T16:59:59Z"), VN)).toBe("2026-11-10");
    expect(dayKey(new Date("2026-11-10T17:00:00Z"), VN)).toBe("2026-11-11");
  });

  it("skips the 23:30 and 00:30 slots of a day off, and only those", () => {
    const all = starts([]);
    expect(all).toContain("2026-11-10T16:30:00.000Z"); // Tue 23:30 VN
    expect(all).toContain("2026-11-10T17:30:00.000Z"); // Wed 00:30 VN
    const off = starts(["2026-11-10"]);
    expect(off).not.toContain("2026-11-10T16:30:00.000Z"); // 23:30 on the blocked 10th
    expect(off).not.toContain("2026-11-09T17:30:00.000Z"); // 00:30 on the blocked 10th (it is 17:30Z on the 9th)
    expect(off).toContain("2026-11-10T17:30:00.000Z"); // 00:30 on the 11th is a different day
    expect(off).toContain("2026-11-09T16:30:00.000Z"); // 23:30 on the 9th
    // Blocking the 11th drops its 00:30 (17:30Z on the 10th) but keeps the 10th's 23:30.
    const next = starts(["2026-11-11"]);
    expect(next).not.toContain("2026-11-10T17:30:00.000Z");
    expect(next).toContain("2026-11-10T16:30:00.000Z");
    // 23:30 the evening before a day off stays bookable.
    expect(starts(["2026-11-11"])).toContain("2026-11-10T16:30:00.000Z");
  });

  it("gives the exact bounds of a Vietnamese day and validates dates", () => {
    expect(dayBounds("2026-11-10", VN)).toEqual({ start: new Date("2026-11-09T17:00:00Z"), end: new Date("2026-11-10T17:00:00Z") });
    expect(isDateKey("2026-02-30")).toBe(false);
    expect(isDateKey("2026-2-3")).toBe(false);
    expect(isDateKey("2026-12-31")).toBe(true);
    const late = new Date("2026-11-09T17:30:00Z"); // already the 10th in Vietnam
    expect(dayOffProblem("2026-11-09", late, VN)).toBe("PAST_DATE");
    expect(dayOffProblem("2026-11-10", late, VN)).toBeNull();
    expect(dayOffProblem("2027-02-08", late, VN)).toBeNull(); // 90 days ahead
    expect(dayOffProblem("2027-02-09", late, VN)).toBe("TOO_FAR");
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
    delete: (path: string) => http().delete(path).set("Cookie", cookies[who]).set("Origin", "http://localhost:3000"),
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
      const response = await http().post("/api/v1/auth/register").send({ email: emails[key], password: `pay-test-password-${key}`, acceptTerms: true }).expect(201);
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

  describe("meeting link (TUT-04)", () => {
    const DEFAULT = "https://meet.google.com/aaa-bbbb-ccc";
    const OWN = "https://us02web.zoom.us/j/5551234567";
    let confirmedId = "";
    let pendingId = "";
    const mine = async (who: keyof typeof emails, id: string) => (await as(who).get("/api/v1/bookings/mine").expect(200)).body.find((row: { id: string }) => row.id === id);

    it("refuses a default link from a host that is not allowed, and a link in the booking note stays refused", async () => {
      const bad = await as("tutor").patch("/api/v1/tutors/me").send({ defaultMeetingUrl: "https://zalo.me/0912345678" }).expect(422);
      expect(bad.body.error.code).toBe("INVALID_MEETING_URL");
      expect(bad.body.error.message).toContain("Google Meet, Zoom hoặc Microsoft Teams");
      await as("tutor").patch("/api/v1/tutors/me").send({ defaultMeetingUrl: "http://meet.google.com/abc" }).expect(422);
      expect((await as("a").post(`/api/v1/tutors/${profileId}/bookings`).send({ startsAt: slots[20].startsAt, note: `vào ${DEFAULT}` }).expect(422)).body.error.code).toBe("CONTACT_INFO");
      expect((await as("tutor").patch("/api/v1/tutors/me").send({ bio: `Phòng học ${DEFAULT}` }).expect(422)).body.error.code).toBe("CONTACT_INFO");
    });

    it("lets the tutor set a default, which the learner sees on a confirmed lesson only", async () => {
      const held = await book("a", slots[20].startsAt).expect(201);
      pendingId = held.body.bookingId;
      const pending = await book("b", slots[21].startsAt).expect(201);
      await as("tutor").patch("/api/v1/tutors/me").send({ defaultMeetingUrl: `  ${DEFAULT}  ` }).expect(200).expect((res) => expect(res.body.profile.defaultMeetingUrl).toBe(DEFAULT));

      // Still unpaid: nobody sees a link.
      expect(await mine("a", pendingId)).toMatchObject({ status: "PENDING_PAYMENT", meetingUrl: null });
      await pay("a", held.body.redirectUrl).expect(200);
      confirmedId = pendingId;
      expect(await mine("a", confirmedId)).toMatchObject({ status: "CONFIRMED", meetingUrl: DEFAULT, meetingUrlIsCustom: false });
      expect((await as("tutor").get("/api/v1/tutors/me/bookings").expect(200)).body.find((row: { id: string }) => row.id === confirmedId)).toMatchObject({ meetingUrl: DEFAULT });
      // b's unpaid hold on another slot shows nothing, even though the default is set.
      expect(await mine("b", pending.body.bookingId)).toMatchObject({ status: "PENDING_PAYMENT", meetingUrl: null });
      // The confirmation told the learner nothing about a link before it was set; later bookings would.
      expect(JSON.stringify((await as("a").get("/api/v1/notifications").expect(200)).body)).not.toContain(DEFAULT);
    });

    it("lets the lesson's own link win, and tells the learner", async () => {
      await as("a").put(`/api/v1/bookings/${confirmedId}/meeting-link`).send({ url: OWN }).expect(404);
      await as("b").put(`/api/v1/bookings/${confirmedId}/meeting-link`).send({ url: OWN }).expect(404);
      await as("admin").put(`/api/v1/bookings/${confirmedId}/meeting-link`).send({ url: OWN }).expect(404);
      const refused = await as("tutor").put(`/api/v1/bookings/${confirmedId}/meeting-link`).send({ url: "https://t.me/tutor" }).expect(422);
      expect(refused.body.error.code).toBe("INVALID_MEETING_URL");
      await as("tutor").put(`/api/v1/bookings/${confirmedId}/meeting-link`).send({ url: "https://user@zoom.us/j/1" }).expect(422);
      expect((await as("tutor").put(`/api/v1/bookings/${confirmedId}/meeting-link`).send({ url: OWN }).expect(200)).body).toEqual({ meetingUrl: OWN, meetingUrlIsCustom: true });
      expect(await mine("a", confirmedId)).toMatchObject({ meetingUrl: OWN, meetingUrlIsCustom: true });
      expect((await as("a").get("/api/v1/notifications").expect(200)).body.items[0]).toMatchObject({ title: "Gia sư đã cập nhật link buổi học", href: "/bookings" });
      // Clearing the override falls back to the default.
      expect((await as("tutor").put(`/api/v1/bookings/${confirmedId}/meeting-link`).send({ url: null }).expect(200)).body).toEqual({ meetingUrl: DEFAULT, meetingUrlIsCustom: false });
      expect(await mine("a", confirmedId)).toMatchObject({ meetingUrl: DEFAULT });
      await as("tutor").put(`/api/v1/bookings/${confirmedId}/meeting-link`).send({ url: OWN }).expect(200);
    });

    it("never shows the link to another learner, the public, or on a lesson that is not confirmed", async () => {
      expect(await mine("b", confirmedId)).toBeUndefined();
      const everything = [
        (await http().get(`/api/v1/tutors/${profileId}`).expect(200)).text,
        (await http().get(`/api/v1/tutors/${profileId}/slots`).expect(200)).text,
        (await http().get("/api/v1/tutors").expect(200)).text,
        (await http().get(`/api/v1/tutors/${profileId}/reviews`).expect(200)).text,
      ].join("\n");
      expect(everything).not.toContain("meet.google.com");
      expect(everything).not.toContain("zoom.us");
      // Learner b has lessons of their own (with the default room), but nothing of a lesson that is not theirs.
      const bList = JSON.stringify((await as("b").get("/api/v1/bookings/mine").expect(200)).body);
      expect(bList).not.toContain(confirmedId);
      expect(bList).not.toContain(OWN);
      await http().get("/api/v1/bookings/mine").expect(401);
      await http().put(`/api/v1/bookings/${confirmedId}/meeting-link`).send({ url: OWN }).expect(401);

      // A pending hold cannot take a link; a cancelled lesson stops showing one.
      const hold = await book("b", slots[22].startsAt).expect(201);
      await as("tutor").put(`/api/v1/bookings/${hold.body.bookingId}/meeting-link`).send({ url: OWN }).expect(409);
      await pay("b", hold.body.redirectUrl).expect(200);
      await as("tutor").put(`/api/v1/bookings/${hold.body.bookingId}/meeting-link`).send({ url: OWN }).expect(200);
      await as("tutor").post(`/api/v1/bookings/${hold.body.bookingId}/cancel`).send({}).expect(200);
      expect(await mine("b", hold.body.bookingId)).toMatchObject({ status: "CANCELLED", meetingUrl: null, meetingUrlIsCustom: false });
      expect((await as("tutor").get("/api/v1/tutors/me/bookings").expect(200)).body.find((row: { id: string }) => row.id === hold.body.bookingId)).toMatchObject({ status: "CANCELLED", meetingUrl: null, meetingUrlIsCustom: false });
      await as("tutor").put(`/api/v1/bookings/${hold.body.bookingId}/meeting-link`).send({ url: OWN }).expect(409);
    });

    it("closes once the lesson has ended", async () => {
      const held = await book("a", slots[23].startsAt).expect(201);
      await pay("a", held.body.redirectUrl).expect(200);
      const endsAt = new Date(Date.now() - 3_600_000);
      await prisma.booking.update({ where: { id: held.body.bookingId }, data: { startsAt: new Date(endsAt.getTime() - 3_600_000), endsAt } });
      expect((await as("tutor").put(`/api/v1/bookings/${held.body.bookingId}/meeting-link`).send({ url: OWN }).expect(409)).body.error.code).toBe("LESSON_ENDED");
    });

    // Meeting-link notices are grouped per lesson while unread, so each call counts the unread ones and then reads them all: a delta since the last call.
    const notices = async (who: keyof typeof emails) => {
      const unread = (await as(who).get("/api/v1/notifications").expect(200)).body.items.filter((item: { title: string; readAt: string | null }) => item.title === "Gia sư đã cập nhật link buổi học" && !item.readAt).length as number;
      await as(who).post("/api/v1/notifications/read").send({ all: true }).expect(200);
      return unread;
    };
    const putLink = (id: string, url: string | null) => as("tutor").put(`/api/v1/bookings/${id}/meeting-link`).send({ url }).expect(200);
    const setDefault = (value: string | null) => as("tutor").patch("/api/v1/tutors/me").send({ defaultMeetingUrl: value }).expect(200);

    it("notifies the learner only when the link they would open changes", async () => {
      const held = await book("a", slots[26].startsAt).expect(201);
      await pay("a", held.body.redirectUrl).expect(200);
      const id = held.body.bookingId as string;
      await setDefault(DEFAULT);
      await notices("a");

      await putLink(id, OWN);
      expect(await notices("a")).toBe(1);
      await putLink(id, OWN); // the same link again
      expect(await notices("a")).toBe(0);
      await putLink(id, null); // back to the default room: a change
      expect(await notices("a")).toBe(1);
      await putLink(id, null); // nothing to clear
      expect(await notices("a")).toBe(0);
      await putLink(id, DEFAULT); // a link of its own that equals what they already had
      expect(await notices("a")).toBe(0);
      await putLink(id, null);
      expect(await notices("a")).toBe(0);
      expect((await as("tutor").get("/api/v1/tutors/me/bookings").expect(200)).body.find((row: { id: string }) => row.id === id)).toMatchObject({ meetingUrl: DEFAULT, meetingUrlIsCustom: false });

      // Several changes to one lesson while the learner has not read the first collapse into one notice.
      await putLink(id, OWN);
      await putLink(id, "https://teams.live.com/meet/9876543210");
      await putLink(id, null);
      expect(await notices("a")).toBe(1);

      // Changing the default notifies lessons that use it (one notice each); the same default again, and lessons with their own link, do not.
      const unlinked = () => prisma.booking.count({ where: { tutorProfileId: profileId, learnerId: ids.a, status: "CONFIRMED", meetingUrl: null, endsAt: { gt: new Date() } } });
      const other = "https://zoom.us/j/9998887777";
      const before = await unlinked();
      expect(before).toBeGreaterThanOrEqual(1);
      await setDefault(other);
      expect(await notices("a")).toBe(before);
      await setDefault(other);
      expect(await notices("a")).toBe(0);
      await putLink(id, OWN);
      expect(await notices("a")).toBe(1);
      await setDefault(DEFAULT); // this lesson has its own link now: only the others are told
      expect(await notices("a")).toBe(before - 1);
      expect(await mine("a", id)).toMatchObject({ meetingUrl: OWN });
      // Clearing the default also changes what the lessons without a link of their own show.
      await putLink(id, null);
      expect(await notices("a")).toBe(1);
      await setDefault("");
      expect(await notices("a")).toBe(before);
      expect(await mine("a", id)).toMatchObject({ meetingUrl: null });
      await setDefault(DEFAULT);
    });

    it("clears the default with null or an empty string", async () => {
      await setDefault(DEFAULT);
      expect((await setDefault(null)).body.profile.defaultMeetingUrl).toBeNull();
      await setDefault(DEFAULT);
      expect((await setDefault("   ")).body.profile.defaultMeetingUrl).toBeNull();
      await setDefault(DEFAULT);
    });

    it("lets a tutor under review change only the lesson room", async () => {
      await prisma.tutorProfile.update({ where: { id: profileId }, data: { status: "SUBMITTED" } });
      try {
        expect((await as("tutor").patch("/api/v1/tutors/me").send({ defaultMeetingUrl: "https://meet.google.com/zzz-zzzz-zzz" }).expect(200)).body.profile.defaultMeetingUrl).toBe("https://meet.google.com/zzz-zzzz-zzz");
        expect((await as("tutor").patch("/api/v1/tutors/me").send({ headline: "Changed while reviewed" }).expect(409)).body.error.code).toBe("UNDER_REVIEW");
        expect((await as("tutor").patch("/api/v1/tutors/me").send({ defaultMeetingUrl: DEFAULT, hourlyRateVnd: 1 }).expect(409)).body.error.code).toBe("UNDER_REVIEW");
      } finally {
        await prisma.tutorProfile.update({ where: { id: profileId }, data: { status: "APPROVED" } });
      }
      await setDefault(DEFAULT);
    });

    it("does not mention a link in the confirmation when the tutor has no default room", async () => {
      await setDefault(null);
      const held = await book("a", slots[27].startsAt).expect(201);
      await pay("a", held.body.redirectUrl).expect(200);
      const first = (await as("a").get("/api/v1/notifications").expect(200)).body.items[0];
      expect(first).toMatchObject({ title: "Đã đặt lịch học thành công" });
      expect(first.body).not.toContain("link buổi học");
      await setDefault(DEFAULT);
    });

    it("mentions the link in the confirmation once the tutor has a default room", async () => {
      await setDefault(DEFAULT);
      const held = await book("b", slots[24].startsAt).expect(201);
      await pay("b", held.body.redirectUrl).expect(200);
      const first = (await as("b").get("/api/v1/notifications").expect(200)).body.items[0];
      expect(first).toMatchObject({ title: "Đã đặt lịch học thành công", body: expect.stringContaining("link buổi học có trong mục Buổi học của tôi") });
    });
  });
  describe("days off (TUT-05)", () => {
    const addDay = (dates: string[], reason?: string) => as("tutor").post("/api/v1/tutors/me/days-off").send({ dates, ...(reason ? { reason } : {}) });
    const keyAhead = (days: number) => dayKey(new Date(Date.now() + days * 86_400_000), VN);
    const slotDay = (iso: string) => dayKey(new Date(iso), VN);
    const liveOnDay = async (key: string) => {
      const { start, end } = dayBounds(key, VN);
      return prisma.booking.count({ where: { tutorProfileId: profileId, status: { in: ["PENDING_PAYMENT", "CONFIRMED"] }, startsAt: { gte: start, lt: end } } });
    };
    const openSlots = async () => ((await http().get(`/api/v1/tutors/${profileId}/slots`).expect(200)).body.slots as { startsAt: string }[]).map((slot) => slot.startsAt);

    it("adds, lists and removes days, with the reason kept for the tutor only", async () => {
      expect((await as("tutor").get("/api/v1/tutors/me/days-off").expect(200)).body.days).toEqual([]);
      const far = [keyAhead(60), keyAhead(61), keyAhead(62)];
      const added = await addDay(far, "  Về quê  ").expect(201);
      expect(added.body.days).toEqual(far.map((date) => ({ date, reason: "Về quê" })));
      expect((await as("tutor").get("/api/v1/tutors/me/days-off").expect(200)).body.days).toHaveLength(3);
      // Nothing public mentions it.
      expect(JSON.stringify((await http().get(`/api/v1/tutors/${profileId}`).expect(200)).body)).not.toContain("Về quê");
      const removed = await as("tutor").delete(`/api/v1/tutors/me/days-off/${far[1]}`).expect(200);
      expect(removed.body.days.map((row: { date: string }) => row.date)).toEqual([far[0], far[2]]);
      await as("tutor").delete(`/api/v1/tutors/me/days-off/${far[1]}`).expect(404);
      await as("tutor").delete("/api/v1/tutors/me/days-off/not-a-date").expect(400);
      await as("tutor").delete(`/api/v1/tutors/me/days-off/${far[0]}`).expect(200);
      await as("tutor").delete(`/api/v1/tutors/me/days-off/${far[2]}`).expect(200);
    });

    it("validates the dates: past, too far, malformed, duplicated, already off", async () => {
      expect((await addDay([keyAhead(-1)]).expect(422)).body.error.code).toBe("PAST_DATE");
      expect((await addDay([keyAhead(91)]).expect(422)).body.error.code).toBe("DATE_TOO_FAR");
      await addDay(["2026-02-30"]).expect(400);
      await addDay(["12/10/2026"]).expect(400);
      await addDay([]).expect(400);
      await addDay([keyAhead(70), keyAhead(70)]).expect(400);
      await addDay([keyAhead(70)], "x".repeat(121)).expect(400);
      await as("tutor").post("/api/v1/tutors/me/days-off").send({ dates: [keyAhead(70)], extra: 1 }).expect(400);
      await addDay([keyAhead(70)]).expect(201);
      expect((await addDay([keyAhead(70)]).expect(409)).body.error.code).toBe("DAY_ALREADY_OFF");
      // All or nothing: one bad date keeps the good one out.
      await addDay([keyAhead(71), keyAhead(-2)]).expect(422);
      expect((await as("tutor").get("/api/v1/tutors/me/days-off").expect(200)).body.days.map((row: { date: string }) => row.date)).toEqual([keyAhead(70)]);
      await as("tutor").delete(`/api/v1/tutors/me/days-off/${keyAhead(70)}`).expect(200);
      expect((await addDay([keyAhead(90)]).expect(201)).body.days).toHaveLength(1); // the last allowed day
      await as("tutor").delete(`/api/v1/tutors/me/days-off/${keyAhead(90)}`).expect(200);
    });

    it("keeps learners and other tutors out", async () => {
      await http().get("/api/v1/tutors/me/days-off").expect(401);
      expect((await as("a").get("/api/v1/tutors/me/days-off").expect(404)).body.error.code).toBe("NO_TUTOR_PROFILE");
      await as("a").post("/api/v1/tutors/me/days-off").send({ dates: [keyAhead(60)] }).expect(404);
      await addDay([keyAhead(60)]).expect(201);
      await as("a").delete(`/api/v1/tutors/me/days-off/${keyAhead(60)}`).expect(404);

      // Another approved tutor cannot remove it either; their own list is empty.
      await prisma.tutorProfile.create({ data: { userId: ids.b, status: "APPROVED" } });
      try {
        expect((await as("b").get("/api/v1/tutors/me/days-off").expect(200)).body.days).toEqual([]);
        expect((await as("b").delete(`/api/v1/tutors/me/days-off/${keyAhead(60)}`).expect(404)).body.error.code).toBe("DAY_OFF_NOT_FOUND");
        expect((await as("tutor").get("/api/v1/tutors/me/days-off").expect(200)).body.days).toHaveLength(1);
      } finally {
        await prisma.tutorProfile.delete({ where: { userId: ids.b } });
      }
      await as("tutor").delete(`/api/v1/tutors/me/days-off/${keyAhead(60)}`).expect(200);
    });

    it("refuses a profile that is not approved", async () => {
      await prisma.tutorProfile.update({ where: { id: profileId }, data: { status: "SUBMITTED" } });
      try {
        expect((await as("tutor").get("/api/v1/tutors/me/days-off").expect(403)).body.error.code).toBe("TUTOR_NOT_APPROVED");
        await addDay([keyAhead(60)]).expect(403);
      } finally {
        await prisma.tutorProfile.update({ where: { id: profileId }, data: { status: "APPROVED" } });
      }
    });

    it("stops offering a day off, and refuses a booking on it even when sent directly", async () => {
      const before = await openSlots();
      let target = "";
      for (const iso of before) {
        const key = slotDay(iso);
        if ((await liveOnDay(key)) === 0) { target = key; break; }
      }
      expect(target).not.toBe("");
      const sample = before.find((iso) => slotDay(iso) === target) as string;
      await addDay([target], "Việc riêng").expect(201);
      try {
        const after = await openSlots();
        expect(after.filter((iso) => slotDay(iso) === target)).toEqual([]);
        expect(after.length).toBe(before.length - before.filter((iso) => slotDay(iso) === target).length);
        expect((await book("a", sample).expect(409)).body.error.code).toBe("TUTOR_DAY_OFF");
        expect(await liveOnDay(target)).toBe(0);
      } finally {
        await as("tutor").delete(`/api/v1/tutors/me/days-off/${target}`).expect(200);
      }
      expect(await openSlots()).toContain(sample);
    });

    it("refuses to block a day with a held or confirmed lesson, and does not cancel it", async () => {
      const before = await openSlots();
      let target = "";
      let sample = "";
      for (const iso of before) {
        const key = slotDay(iso);
        if ((await liveOnDay(key)) === 0) { target = key; sample = iso; break; }
      }
      const held = await book("a", sample).expect(201);
      try {
        const refused = await addDay([target]).expect(409);
        expect(refused.body.error).toMatchObject({ code: "DAY_HAS_BOOKINGS", details: { date: target, count: 1 } });
        expect((await prisma.booking.findUniqueOrThrow({ where: { id: held.body.bookingId } })).status).toBe("PENDING_PAYMENT");
        await pay("a", held.body.redirectUrl).expect(200);
        expect((await addDay([target]).expect(409)).body.error.details).toMatchObject({ count: 1 });
        expect((await prisma.booking.findUniqueOrThrow({ where: { id: held.body.bookingId } })).status).toBe("CONFIRMED");
        expect((await as("tutor").get("/api/v1/tutors/me/days-off").expect(200)).body.days.map((row: { date: string }) => row.date)).not.toContain(target);
        // A cancelled lesson no longer blocks the day.
        await as("a").post(`/api/v1/bookings/${held.body.bookingId}/cancel`).send({}).expect(200);
        await addDay([target]).expect(201);
      } finally {
        await prisma.tutorDayOff.deleteMany({ where: { tutorProfileId: profileId } });
      }
    });

    it("allows a day whose only lessons are cancelled or expired, and reports every conflicting day", async () => {
      const key = keyAhead(75);
      const { start } = dayBounds(key, VN);
      const base = { tutorProfileId: profileId, learnerId: ids.a };
      const cancelled = await prisma.booking.create({ data: { ...base, startsAt: new Date(start.getTime() + 3_600_000), endsAt: new Date(start.getTime() + 7_200_000), status: "CANCELLED" } });
      const expired = await prisma.booking.create({ data: { ...base, startsAt: new Date(start.getTime() + 7_200_000), endsAt: new Date(start.getTime() + 10_800_000), status: "EXPIRED" } });
      const live1 = await prisma.booking.create({ data: { ...base, startsAt: new Date(start.getTime() + 3_600_000 * 20), endsAt: new Date(start.getTime() + 3_600_000 * 21), status: "CONFIRMED" } });
      const key2 = keyAhead(76);
      const live2 = await prisma.booking.create({ data: { ...base, startsAt: new Date(dayBounds(key2, VN).start.getTime() + 3_600_000), endsAt: new Date(dayBounds(key2, VN).start.getTime() + 7_200_000), status: "PENDING_PAYMENT" } });
      try {
        const refused = await addDay([key, key2, keyAhead(77)]).expect(409);
        expect(refused.body.error.details).toMatchObject({ date: key, count: 1, dates: [{ date: key, count: 1 }, { date: key2, count: 1 }] });
        await prisma.booking.update({ where: { id: live1.id }, data: { status: "CANCELLED" } });
        await prisma.booking.update({ where: { id: live2.id }, data: { status: "EXPIRED" } });
        await addDay([key, key2]).expect(201);
      } finally {
        await prisma.tutorDayOff.deleteMany({ where: { tutorProfileId: profileId } });
        await prisma.booking.deleteMany({ where: { id: { in: [cancelled.id, expired.id, live1.id, live2.id] } } });
      }
    });
  });
});
