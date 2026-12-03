import { describe, expect, it } from "vitest";
import { maskTail, normalizePayosWebhookUrl, readConfirmWebhookReply } from "../src/payments/payos-webhook-setup";

const PATH = "/api/v1/payments/webhook/payos";

describe("payOS webhook setup (PAY-05)", () => {
  it("accepts the full URL and a bare https origin", () => {
    expect(normalizePayosWebhookUrl(`https://a-b.trycloudflare.com${PATH}`)).toBe(`https://a-b.trycloudflare.com${PATH}`);
    expect(normalizePayosWebhookUrl(`https://a-b.trycloudflare.com${PATH}/`)).toBe(`https://a-b.trycloudflare.com${PATH}`);
    expect(normalizePayosWebhookUrl("https://a-b.trycloudflare.com")).toBe(`https://a-b.trycloudflare.com${PATH}`);
    expect(normalizePayosWebhookUrl("  https://a-b.trycloudflare.com/ ")).toBe(`https://a-b.trycloudflare.com${PATH}`);
  });

  it("rejects empty, http, another path, or a query string", () => {
    expect(() => normalizePayosWebhookUrl("")).toThrow();
    expect(() => normalizePayosWebhookUrl("not a url")).toThrow();
    expect(() => normalizePayosWebhookUrl(`http://x.test${PATH}`)).toThrow(/https/);
    expect(() => normalizePayosWebhookUrl("https://x.test/api/v1/payments/webhook/sepay")).toThrow(/must end with/);
    expect(() => normalizePayosWebhookUrl(`https://x.test${PATH}?a=1`)).toThrow(/query/);
  });

  it("masks an account number to its last 4 digits", () => {
    expect(maskTail("0123456789")).toBe("******6789");
    expect(maskTail("123")).toBe("****");
    expect(maskTail(undefined)).toBeNull();
  });

  it("reads a success answer (HTTP 200, code 00) and masks the account", () => {
    expect(readConfirmWebhookReply(200, { code: "00", desc: "success", data: { accountName: "NGUYEN VAN A", accountNumber: "0123456789" } })).toEqual({
      ok: true,
      accountName: "NGUYEN VAN A",
      accountNumberMasked: "******6789",
    });
    expect(readConfirmWebhookReply(200, { code: "00" })).toEqual({ ok: true, accountName: null, accountNumberMasked: null });
  });

  it("reads failures without inventing success", () => {
    expect(readConfirmWebhookReply(200, { code: "20", desc: "Webhook url invalid" })).toEqual({ ok: false, code: "20", desc: "Webhook url invalid" });
    expect(readConfirmWebhookReply(401, { code: "401", desc: "Unauthorized" })).toEqual({ ok: false, code: "HTTP 401 / 401", desc: "Unauthorized" });
    expect(readConfirmWebhookReply(502, null)).toEqual({ ok: false, code: "HTTP 502", desc: "no reason given" });
    expect(readConfirmWebhookReply(201, { code: "00" }).ok).toBe(false);
  });

  it("handles fragment, userinfo and port", () => {
    expect(() => normalizePayosWebhookUrl(`https://x.test${PATH}#top`)).toThrow(/fragment/);
    expect(normalizePayosWebhookUrl("https://x.test:8443")).toBe(`https://x.test:8443${PATH}`);
    expect(normalizePayosWebhookUrl(`https://x.test:443${PATH}`)).toBe(`https://x.test${PATH}`);
    expect(() => normalizePayosWebhookUrl(`https://user:pw@x.test${PATH}`)).toThrow(/user name/);
  });

  it("treats numeric code 0 and \"0\" as failures, and a non-JSON 200 as a failure", () => {
    expect(readConfirmWebhookReply(200, { code: 0, desc: "x" }).ok).toBe(false);
    expect(readConfirmWebhookReply(200, { code: "0", desc: "x" }).ok).toBe(false);
    expect(readConfirmWebhookReply(200, "<html>oops</html>")).toEqual({ ok: false, code: "unknown", desc: "no reason given" });
    expect(readConfirmWebhookReply(200, null).ok).toBe(false);
  });
});
