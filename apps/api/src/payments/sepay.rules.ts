import { randomInt } from "node:crypto";

/**
 * PAY-03 — SePay (sepay.vn) as pure rules: the transfer content code, the
 * VietQR image URL and the webhook payload. No network, no database.
 *
 * Source (developer.sepay.vn, read 2026-11-29):
 *  - payload: { id, gateway, transactionDate, accountNumber, subAccount, code,
 *    content, transferType: "in" | "out", description, transferAmount,
 *    accumulated, referenceCode }; `id` is the SePay transaction id and the
 *    dedup key; `content` is the memo exactly as the bank sent it; `code` is
 *    the payment code SePay extracted (null when its configuration finds none).
 *  - QR image: https://vietqr.app/img?acc={account}&bank={bank}&amount={vnd}&des={content}
 */

export const SEPAY_QR_BASE = "https://vietqr.app/img";

/** No 0/O/1/I: a code someone types by hand cannot be misread. */
const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
export const TRANSFER_CODE_LENGTH = 10;

export function generateTransferCode(prefix: string): string {
  let code = prefix;
  for (let index = 0; index < TRANSFER_CODE_LENGTH; index += 1) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return code;
}

/** What a bank leaves of a memo: case, spaces, dots and dashes are not reliable. */
const squash = (text: string) => text.toUpperCase().replace(/[^A-Z0-9]/g, "");

/**
 * Every transfer code a memo could hold, in order of appearance. Banks add
 * their own words ("MBVCB.123.IW AB12CD34EF.CT tu A"), change case and may
 * split the code with spaces, so the memo is squashed to letters and digits
 * and every "prefix + 10 characters" window is a candidate; the caller keeps
 * the one that is a real order.
 */
export function extractTransferCodes(prefix: string, ...texts: (string | null | undefined)[]): string[] {
  const found: string[] = [];
  for (const text of texts) {
    if (!text) continue;
    const flat = squash(text);
    for (let from = flat.indexOf(prefix); from !== -1; from = flat.indexOf(prefix, from + 1)) {
      const candidate = flat.slice(from, from + prefix.length + TRANSFER_CODE_LENGTH);
      if (candidate.length === prefix.length + TRANSFER_CODE_LENGTH && !found.includes(candidate)) found.push(candidate);
    }
  }
  return found;
}

export function buildQrUrl(input: { accountNumber: string; bankCode: string; amountVnd: number; transferContent: string }): string {
  const query = new URLSearchParams({ acc: input.accountNumber, bank: input.bankCode, amount: String(input.amountVnd), des: input.transferContent });
  return `${SEPAY_QR_BASE}?${query.toString()}`;
}

export type SepayTransfer = { id: string; incoming: boolean; amountVnd: number; content: string; code: string | null };

/** SePay's transaction id when the body carries a usable one (a test send has 0), else null. */
export function sepayIdOf(body: unknown): string | null {
  const raw = body && typeof body === "object" ? (body as Record<string, unknown>).id : null;
  // The docs say integer; a numeric string is the same id. Only a true test send (0) has nothing to keep.
  const id = typeof raw === "string" && /^\d{1,15}$/.test(raw.trim()) ? Number(raw.trim()) : raw;
  return typeof id === "number" && Number.isSafeInteger(id) && id > 0 ? String(id) : null;
}

/** Whole VND from a number or a numeric string ("350000", "350000.00"); null for anything else. */
function wholeVnd(value: unknown): number | null {
  const number = typeof value === "string" && /^\d{1,15}(\.0+)?$/.test(value.trim()) ? Number(value.trim()) : value;
  return typeof number === "number" && Number.isSafeInteger(number) && number > 0 ? number : null;
}

/**
 * Reads the fields we need; null when the body is not a usable transaction (the caller keeps a trace of it when
 * it has an id). Money going out is read as "not incoming" without looking at its amount.
 */
export function parseSepayPayload(body: unknown): SepayTransfer | null {
  const id = sepayIdOf(body);
  if (!id) return null;
  const data = body as Record<string, unknown>;
  if (data.transferType !== "in" && data.transferType !== "out") return null;
  const amount = data.transferType === "out" ? 0 : wholeVnd(data.transferAmount);
  if (amount === null) return null;
  return {
    id,
    incoming: data.transferType === "in",
    amountVnd: amount,
    content: typeof data.content === "string" ? data.content : "",
    code: typeof data.code === "string" ? data.code : null,
  };
}

/** `Authorization: Apikey KEY` (SePay docs, "API Key"): the key, or null when the header has another shape. */
export function apiKeyFrom(header: string | string[] | undefined): string | null {
  const value = Array.isArray(header) ? header[0] : header;
  if (!value || !/^apikey /i.test(value)) return null;
  return value.slice(7).trim();
}
