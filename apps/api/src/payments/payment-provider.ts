import { timingSafeEqual } from "node:crypto";
import { Logger } from "@nestjs/common";
import { createRequestSignatureString, descriptionFor, generateOrderCode, isOurOrderCode, parsePayosWebhook, payosSignatureString, signPayos, wholeNumber } from "./payos.rules";

/**
 * PAY-01 — the payment provider behind one interface.
 *
 * A provider tells us about payments through signed webhooks only. The
 * signature is checked before anything is read, and every event is stored
 * once (PaymentEvent), so a replayed webhook changes nothing.
 *
 * PAY-04: PayosPaymentProvider is the one real provider: payOS's hosted payment
 * page (VietQR), confirmed by its signed webhook. payOS has no refund API, so
 * refunds are by hand. With no provider ("none"), booking a paid lesson says
 * payments are not available yet.
 *
 * PAY-06 removed the development mock and the SePay provider. Automated tests
 * inject their own fake through the PAYMENT_PROVIDER token (apps/api/test/support).
 */

/** UNREADABLE: money-like event we could not read (kept for an admin; never applied). */
export type PaymentEventType = "PAID" | "FAILED" | "UNREADABLE";

/**
 * Providers whose money is returned by hand (a bank transfer has no refund API). Decided by the order's own provider.
 * "sepay" stays here only for old orders (PAY-03, removed in PAY-06): their money still has to be sent back by hand.
 */
export const refundsByHand = (providerName: string): boolean => providerName === "sepay" || providerName === "payos";
export type VerifiedEvent = {
  eventId: string;
  reference: string;
  /** Every reference the event may belong to (a bank memo can hold several look-alikes); defaults to [reference]. */
  references?: string[];
  type: PaymentEventType;
  amountVnd: number;
};

export type CheckoutResult = { reference: string; redirectUrl: string | null };

export interface PaymentProvider {
  readonly name: string;
  readonly isTestMode: boolean;
  readonly available: boolean;
  /** True when money cannot be returned through the provider: an admin sends it back by hand. */
  readonly manualRefund: boolean;
  /** `expiresAt`: when the hold lapses; a provider that can stops accepting money for the checkout then (PAY-04). */
  createCheckout(input: { orderId: string; amountVnd: number; description: string; returnUrl: string; expiresAt?: Date }): Promise<CheckoutResult>;
  /** Checks the credentials and reads the event; throws on a bad one. null: authentic, but nothing to apply (e.g. money going out). */
  verifyWebhook(headers: Record<string, string | string[] | undefined>, rawBody: string): VerifiedEvent | null;
  refund(input: { reference: string; amountVnd: number }): Promise<{ refundReference: string }>;
  /** Best-effort: stops an unpaid checkout from being paid (PAY-04). Throws on failure; the caller logs it and goes on. */
  cancelCheckout?(reference: string): Promise<void>;
}

export const PAYMENT_PROVIDER = Symbol("PAYMENT_PROVIDER");

export class InvalidSignatureError extends Error {
  constructor() {
    super("The webhook signature does not match.");
  }
}

export class PaymentsUnavailableError extends Error {
  constructor() {
    super("Payments are not available on this server yet.");
  }
}

/** No provider configured: paid bookings are unavailable, and say so. */
export class UnavailablePaymentProvider implements PaymentProvider {
  readonly name = "none";
  readonly isTestMode = false;
  readonly available = false;
  readonly manualRefund = false;

  createCheckout(): Promise<CheckoutResult> {
    return Promise.reject(new PaymentsUnavailableError());
  }

  verifyWebhook(): VerifiedEvent {
    throw new InvalidSignatureError();
  }

  refund(): Promise<{ refundReference: string }> {
    return Promise.reject(new PaymentsUnavailableError());
  }
}

export type PayosConfig = { clientId: string; apiKey: string; checksumKey: string; apiBase: string };
export const PAYOS_DEFAULT_API_BASE = "https://api-merchant.payos.vn";
const PAYOS_TIMEOUT_MS = 10_000;

/** The learner is sent to this address with their money: it must be a payOS page over https. */
export function isPayosCheckoutUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && (url.hostname === "payos.vn" || url.hostname.endsWith(".payos.vn"));
  } catch {
    return false;
  }
}

/** payOS could not make a payment link (an error code, a bad answer or no answer). The message never holds a key. */
export class PayosApiError extends Error {}

type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal: AbortSignal }) => Promise<{ status: number; json(): Promise<unknown> }>;

/** payOS: a hosted payment page with a VietQR, confirmed by payOS's signed webhook (PAY-04). Real money. */
export class PayosPaymentProvider implements PaymentProvider {
  readonly name = "payos";
  readonly isTestMode = false;
  readonly available = true;
  readonly manualRefund = true;
  private readonly log = new Logger("Payments");

  constructor(
    private readonly config: PayosConfig,
    private readonly fetchImpl: FetchLike = fetch as unknown as FetchLike,
    private readonly timeoutMs: number = PAYOS_TIMEOUT_MS,
  ) {}

  async createCheckout(input: { orderId: string; amountVnd: number; returnUrl: string; expiresAt?: Date }): Promise<CheckoutResult> {
    const orderCode = generateOrderCode();
    const description = descriptionFor(orderCode);
    // payOS appends its own query (code, id, cancel, status, orderCode) to both addresses; "cancel=true" marks a cancellation.
    const urls = { returnUrl: input.returnUrl, cancelUrl: input.returnUrl };
    const signature = signPayos(this.config.checksumKey, createRequestSignatureString({ amount: input.amountVnd, description, orderCode, ...urls }));
    const body: Record<string, unknown> = { orderCode, amount: input.amountVnd, description, ...urls, signature };
    if (input.expiresAt) body.expiredAt = Math.floor(input.expiresAt.getTime() / 1000);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    let answer: unknown;
    try {
      const response = await this.fetchImpl(`${this.config.apiBase.replace(/\/+$/, "")}/v2/payment-requests`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-client-id": this.config.clientId, "x-api-key": this.config.apiKey },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (response.status === 429) throw new PayosApiError("payOS is busy (HTTP 429); try again in a moment.");
      answer = await response.json().catch(() => null);
    } catch (error) {
      if (error instanceof PayosApiError) throw error;
      throw new PayosApiError(controller.signal.aborted ? "payOS did not answer in time." : "payOS could not be reached.");
    } finally {
      clearTimeout(timer);
    }
    const reply = (answer ?? {}) as { code?: unknown; desc?: unknown; data?: { checkoutUrl?: unknown } };
    const checkoutUrl = reply.data?.checkoutUrl;
    if (reply.code !== "00" || typeof checkoutUrl !== "string" || !isPayosCheckoutUrl(checkoutUrl)) {
      this.log.error(`payOS refused to create a payment link: code ${String(reply.code)}, ${String(reply.desc)}`);
      throw new PayosApiError(`payOS refused the payment link (code ${String(reply.code ?? "unknown")}: ${String(reply.desc ?? "no reason given")}).`);
    }
    return { reference: String(orderCode), redirectUrl: checkoutUrl };
  }

  /** Cancels the payment link of an order whose hold ended (`POST /v2/payment-requests/{orderCode}/cancel`). */
  async cancelCheckout(reference: string): Promise<void> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchImpl(`${this.config.apiBase.replace(/\/+$/, "")}/v2/payment-requests/${encodeURIComponent(reference)}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-client-id": this.config.clientId, "x-api-key": this.config.apiKey },
        body: JSON.stringify({ cancellationReason: "The booking hold ended." }),
        signal: controller.signal,
      });
      const answer = (await response.json().catch(() => null)) as { code?: unknown; desc?: unknown } | null;
      if (answer?.code !== "00") throw new PayosApiError(`payOS did not cancel the payment link (HTTP ${response.status}, code ${String(answer?.code ?? "unknown")}).`);
    } catch (error) {
      if (error instanceof PayosApiError) throw error;
      throw new PayosApiError(controller.signal.aborted ? "payOS did not answer in time." : "payOS could not be reached.");
    } finally {
      clearTimeout(timer);
    }
  }

  /** The signature over `data`, compared in constant time; anything missing or unreadable is a bad signature. */
  verifyWebhook(_headers: Record<string, string | string[] | undefined>, rawBody: string): VerifiedEvent | null {
    const parsed = parsePayosWebhook(JSON.parse(rawBody));
    if (!parsed) throw new InvalidSignatureError();
    const expected = Buffer.from(signPayos(this.config.checksumKey, payosSignatureString(parsed.data)));
    const given = Buffer.from(parsed.signature.toLowerCase());
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw new InvalidSignatureError();

    // Only `data` is signed: the envelope's `success` and `code` can be changed by anyone, so they decide nothing here.
    const { data } = parsed;
    const paid = data.code === "00";
    const orderCode = wholeNumber(data.orderCode);
    const bankReference = typeof data.reference === "string" && data.reference.trim() && !/^(null|undefined)$/.test(data.reference.trim()) ? data.reference.trim() : null;
    const linkId = typeof data.paymentLinkId === "string" && data.paymentLinkId ? data.paymentLinkId : null;
    if (parsed.success !== paid || (parsed.code === "00") !== paid) this.log.warn("payOS webhook: the unsigned envelope disagrees with the signed data; the signed data decides.");

    // Signed as paid, but the order code cannot be read: could be real money, kept for an admin with no order to link.
    if (paid && orderCode === null) {
      this.log.error("payOS payment with an unreadable order code; kept for an admin.");
      const eventId = linkId ? `payos:${linkId}${bankReference ? `:${bankReference}` : ""}` : `payos:unreadable:${bankReference ?? parsed.signature.toLowerCase().slice(0, 32)}`;
      return { eventId, reference: "", references: [], type: "UNREADABLE", amountVnd: 0 };
    }
    // A readable order code that is not ours (the sample payOS sends when the webhook URL is set is 123): nothing to keep.
    if (orderCode === null || !isOurOrderCode(orderCode)) {
      this.log.log("payOS webhook for an order code that is not ours (a sample or a test send); acknowledged.");
      return null;
    }
    // Not paid (payOS calls the webhook for paid links): acknowledged, never confirms a booking.
    if (!paid) {
      this.log.log(`payOS webhook for order ${orderCode} is not a successful payment; acknowledged.`);
      return null;
    }
    // One payment link can receive more than one real bank transaction (a part payment, then the rest, or a double
    // payment): the bank's own reference tells them apart, so none is dropped as a duplicate.
    const base = `payos:${linkId ?? `order-${orderCode}`}`;
    const eventId = bankReference ? `${base}:${bankReference}` : base;
    const amountVnd = wholeNumber(data.amount);
    if (amountVnd === null) {
      this.log.error(`payOS payment for order ${orderCode} has an unreadable amount; kept for an admin.`);
      return { eventId, reference: String(orderCode), references: [String(orderCode)], type: "UNREADABLE", amountVnd: 0 };
    }
    return { eventId, reference: String(orderCode), type: "PAID", amountVnd };
  }

  refund(): Promise<{ refundReference: string }> {
    return Promise.reject(new Error("payOS has no refund API; PaymentsService marks the order for a manual refund instead."));
  }
}

/** Reads and checks the PAYOS_* variables; every problem is named, no value is printed. */
export function payosConfigFromEnv(env: Record<string, string | undefined>): PayosConfig {
  const read = (name: string) => env[name]?.trim() ?? "";
  const problems: string[] = [];
  const clientId = read("PAYOS_CLIENT_ID");
  const apiKey = read("PAYOS_API_KEY");
  const checksumKey = read("PAYOS_CHECKSUM_KEY");
  const apiBase = read("PAYOS_API_BASE") || PAYOS_DEFAULT_API_BASE;
  if (!clientId) problems.push("PAYOS_CLIENT_ID must be set (the Client ID of the payOS channel)");
  if (!apiKey) problems.push("PAYOS_API_KEY must be set (the API Key of the payOS channel)");
  if (!checksumKey) problems.push("PAYOS_CHECKSUM_KEY must be set (the Checksum Key of the payOS channel)");
  if (!/^https:\/\/\S+$/.test(apiBase)) problems.push("PAYOS_API_BASE must be an https address");
  if (problems.length) throw new Error(`PAYMENT_PROVIDER=payos is not configured: ${problems.join("; ")}.`);
  return { clientId, apiKey, checksumKey, apiBase };
}

/**
 * PAYMENT_PROVIDER=payos|none (default: none, in every environment). payOS moves real
 * money and is allowed anywhere, once its variables are set. The development mock
 * (PAY-06) and SePay (PAY-03) were removed: they are refused like any unknown value.
 * Automated tests do not use this function; they inject a fake provider.
 */
export function createPaymentProvider(env: Record<string, string | undefined>): PaymentProvider {
  const choice = env.PAYMENT_PROVIDER?.trim() || "none";
  if (choice === "payos") return new PayosPaymentProvider(payosConfigFromEnv(env));
  if (choice === "none") return new UnavailablePaymentProvider();
  const removed = choice === "mock" || choice === "sepay" ? ` "${choice}" was removed (PAY-06); automated tests inject their own fake provider.` : "";
  throw new Error(`Unknown PAYMENT_PROVIDER "${choice}". Supported: payos, none.${removed}`);
}
