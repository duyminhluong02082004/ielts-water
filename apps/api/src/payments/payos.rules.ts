import { createHmac, randomBytes } from "node:crypto";

/**
 * PAY-04 — payOS (payos.vn) as pure rules: the order code, the signatures and the
 * webhook payload. No network, no database.
 *
 * Source (payos.vn/docs, read 2026-11-29):
 *  - create link: POST /v2/payment-requests with { orderCode, amount, description, cancelUrl, returnUrl,
 *    expiredAt, signature }; signature = HMAC_SHA256(checksumKey,
 *    "amount=..&cancelUrl=..&description=..&orderCode=..&returnUrl=.."), hex.
 *  - webhook: { code, desc, success, data: { orderCode, amount, description, ..., paymentLinkId, code, desc, ... }, signature };
 *    signature = HMAC_SHA256(checksumKey, `data` with keys sorted alphabetically as "key=value" joined by "&"), hex.
 *    A value null/undefined (or the strings "null"/"undefined") is written as an empty string; arrays and objects as
 *    JSON with sorted keys.
 *  - description: at most 9 characters for a bank account that is not linked through payOS.
 *  - setting the webhook URL makes payOS send a signed SAMPLE payload (orderCode 123, amount 3000) that must be
 *    answered 2XX and must not be applied.
 */

/**
 * The order codes we generate. payOS documents no maximum, only a number; we stay far below Number.MAX_SAFE_INTEGER
 * (about 9.007e15) so JSON, JavaScript and any 64-bit consumer agree, and far above the small values of the
 * documentation's samples (123), so a sample or somebody else's order on a shared merchant account is told apart:
 * 13 to 15 digits, random (an order code must be unique for the merchant, and a guessable one is a bad habit).
 *
 * Honest limit: a code outside the range is ignored (acknowledged, not stored), so it cannot be used to flag
 * money; a code inside the range that matches no order of ours (another system on the same merchant account that
 * happens to use the range) is kept for an admin as UNKNOWN_CODE.
 */
export const ORDER_CODE_MIN = 1_000_000_000_000;
export const ORDER_CODE_MAX = 900_000_000_000_000;

export function generateOrderCode(): number {
  const span = BigInt(ORDER_CODE_MAX - ORDER_CODE_MIN);
  // 8 random bytes reduced modulo the span: the bias (span / 2^64) is far below anything that matters here.
  const value = BigInt(`0x${randomBytes(8).toString("hex")}`) % span;
  return ORDER_CODE_MIN + Number(value);
}

export const isOurOrderCode = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= ORDER_CODE_MIN && value < ORDER_CODE_MAX;

/** "IW" + 7 digits: within payOS's 9-character limit, plain ASCII. */
export const descriptionFor = (orderCode: number): string => `IW${String(orderCode).slice(-7)}`;

export const signPayos = (checksumKey: string, text: string): string => createHmac("sha256", checksumKey).update(text).digest("hex");

/**
 * A value as payOS writes it into the string it signs. Arrays follow the official SDK as far as known: each element's
 * keys sorted, then JSON.stringify. A plain-object value is UNCERTAIN: we write it as JSON with sorted keys, but the
 * SDK may stringify it differently. Every documented `data` field is a scalar, so this is not met today; if payOS adds
 * a nested object, signatures would fail closed (the webhook is rejected, never wrongly accepted).
 */
function signedValue(value: unknown): string {
  if (value === null || value === undefined || value === "null" || value === "undefined") return "";
  if (Array.isArray(value)) return JSON.stringify(value.map((item) => sortDeep(item)));
  if (typeof value === "object") return JSON.stringify(sortDeep(value));
  return String(value);
}

function sortDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortDeep);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, sortDeep((value as Record<string, unknown>)[key])]),
    );
  }
  return value;
}

/** The text payOS signs for a webhook: the keys of `data`, sorted, as key=value joined by &. */
export function payosSignatureString(data: Record<string, unknown>): string {
  return Object.keys(data)
    .sort()
    .map((key) => `${key}=${signedValue(data[key])}`)
    .join("&");
}

export function createRequestSignatureString(input: { amount: number; cancelUrl: string; description: string; orderCode: number; returnUrl: string }): string {
  return `amount=${input.amount}&cancelUrl=${input.cancelUrl}&description=${input.description}&orderCode=${input.orderCode}&returnUrl=${input.returnUrl}`;
}

export type PayosWebhook = {
  signature: string;
  data: Record<string, unknown>;
  success: boolean | null;
  code: string | null;
};

/** The envelope of a webhook: its signature and its `data`; null when either is missing (nothing to verify). */
export function parsePayosWebhook(body: unknown): PayosWebhook | null {
  if (!body || typeof body !== "object") return null;
  const record = body as Record<string, unknown>;
  const data = record.data;
  if (typeof record.signature !== "string" || !record.signature || !data || typeof data !== "object" || Array.isArray(data)) return null;
  return {
    signature: record.signature,
    data: data as Record<string, unknown>,
    success: typeof record.success === "boolean" ? record.success : null,
    code: typeof record.code === "string" ? record.code : null,
  };
}

/** A whole number from a number or a plain numeric string; null for anything else. */
export function wholeNumber(value: unknown): number | null {
  const number = typeof value === "string" && /^\d{1,16}$/.test(value.trim()) ? Number(value.trim()) : value;
  return typeof number === "number" && Number.isSafeInteger(number) && number > 0 ? number : null;
}
