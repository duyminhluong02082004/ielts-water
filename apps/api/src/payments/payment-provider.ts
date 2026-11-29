import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { Logger } from "@nestjs/common";
import { apiKeyFrom, buildQrUrl, extractTransferCodes, generateTransferCode, parseSepayPayload, sepayIdOf } from "./sepay.rules";

/**
 * PAY-01 — the payment provider behind one interface. Which provider
 * (PayOS, VNPay, MoMo…) and the merchant account are product-owner
 * decisions (SOC-00 §4). Until then:
 *   - development uses MockPaymentProvider: a page labelled as a simulation,
 *     orders marked as test mode, money never real — and it refuses to start
 *     in production;
 *   - production has no provider, and booking a paid lesson says payments are
 *     not available yet.
 *
 * A provider tells us about payments through signed webhooks only. The
 * signature is checked before anything is read, and every event is stored
 * once (PaymentEvent), so a replayed webhook changes nothing.
 *
 * PAY-03 adds SepayPaymentProvider: a real bank transfer (VietQR) confirmed by
 * SePay's webhook, authenticated by an API key. There is no redirect: checkout
 * returns payment instructions, and money cannot be sent back through an API,
 * so refunds are marked for an admin to do by hand.
 */

/** UNREADABLE: money-like event we could not read (kept for an admin; never applied). */
export type PaymentEventType = "PAID" | "FAILED" | "UNREADABLE";

/** Providers whose money is returned by hand (a bank transfer has no refund API). Decided by the order's own provider. */
export const refundsByHand = (providerName: string): boolean => providerName === "sepay";
export type VerifiedEvent = {
  eventId: string;
  reference: string;
  /** Every reference the event may belong to (a bank memo can hold several look-alikes); defaults to [reference]. */
  references?: string[];
  type: PaymentEventType;
  amountVnd: number;
};

/** PAY-03: what a learner needs to pay by bank transfer. */
export type PaymentInstruction = {
  kind: "BANK_TRANSFER";
  amountVnd: number;
  transferContent: string;
  bankCode: string;
  accountNumber: string;
  accountName: string;
  qrUrl: string;
};

export type CheckoutResult = { reference: string; redirectUrl: string | null; instruction?: PaymentInstruction };

export interface PaymentProvider {
  readonly name: string;
  readonly isTestMode: boolean;
  readonly available: boolean;
  /** True when money cannot be returned through the provider: an admin sends it back by hand. */
  readonly manualRefund: boolean;
  createCheckout(input: { orderId: string; amountVnd: number; description: string; returnUrl: string }): Promise<CheckoutResult>;
  /** Payment instructions for an open order, rebuilt from its reference (bank transfer only). */
  instructionFor?(reference: string, amountVnd: number): PaymentInstruction | null;
  /** Checks the credentials and reads the event; throws on a bad one. null: authentic, but nothing to apply (e.g. money going out). */
  verifyWebhook(headers: Record<string, string | string[] | undefined>, rawBody: string): VerifiedEvent | null;
  refund(input: { reference: string; amountVnd: number }): Promise<{ refundReference: string }>;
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

export const SIGNATURE_HEADER = "x-mock-signature";

/** Development only (see createPaymentProvider). */
export class MockPaymentProvider implements PaymentProvider {
  readonly name = "mock";
  readonly isTestMode = true;
  readonly available = true;
  readonly manualRefund = false;
  private readonly secret: Buffer;

  constructor(
    private readonly webOrigin: string,
    secret?: string,
  ) {
    this.secret = secret ? Buffer.from(secret) : randomBytes(32);
  }

  async createCheckout(input: { orderId: string; amountVnd: number }): Promise<CheckoutResult> {
    const reference = `mockpay_${randomUUID()}`;
    return { reference, redirectUrl: `${this.webOrigin.replace(/\/+$/, "")}/payments/test?ref=${encodeURIComponent(reference)}&amount=${input.amountVnd}` };
  }

  sign(rawBody: string): string {
    return createHmac("sha256", this.secret).update(rawBody).digest("hex");
  }

  /** What the simulated gateway would POST: a body and its signature. */
  simulate(reference: string, type: PaymentEventType, amountVnd: number): { rawBody: string; signature: string } {
    const rawBody = JSON.stringify({ eventId: `evt_${randomUUID()}`, reference, type, amountVnd });
    return { rawBody, signature: this.sign(rawBody) };
  }

  verifyWebhook(headers: Record<string, string | string[] | undefined>, rawBody: string): VerifiedEvent {
    const given = headers[SIGNATURE_HEADER];
    const signature = Array.isArray(given) ? given[0] : given;
    const expected = this.sign(rawBody);
    if (!signature || signature.length !== expected.length || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) throw new InvalidSignatureError();
    const body = JSON.parse(rawBody) as Partial<VerifiedEvent>;
    if (typeof body.eventId !== "string" || typeof body.reference !== "string" || (body.type !== "PAID" && body.type !== "FAILED") || !Number.isInteger(body.amountVnd)) {
      throw new InvalidSignatureError();
    }
    return { eventId: body.eventId, reference: body.reference, type: body.type, amountVnd: body.amountVnd as number };
  }

  async refund(): Promise<{ refundReference: string }> {
    return { refundReference: `mockrefund_${randomUUID()}` };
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

export type SepayConfig = { apiKey: string; bankCode: string; accountNumber: string; accountName: string; transferPrefix: string };

/** SePay: VietQR transfer to the owner's account, confirmed by SePay's webhook (PAY-03). Real money. */
export class SepayPaymentProvider implements PaymentProvider {
  readonly name = "sepay";
  readonly isTestMode = false;
  readonly available = true;
  readonly manualRefund = true;

  constructor(private readonly config: SepayConfig) {}

  async createCheckout(input: { orderId: string; amountVnd: number }): Promise<CheckoutResult> {
    const reference = generateTransferCode(this.config.transferPrefix);
    return { reference, redirectUrl: null, instruction: this.instructionFor(reference, input.amountVnd) };
  }

  instructionFor(reference: string, amountVnd: number): PaymentInstruction {
    const { bankCode, accountNumber, accountName } = this.config;
    return { kind: "BANK_TRANSFER", amountVnd, transferContent: reference, bankCode, accountNumber, accountName, qrUrl: buildQrUrl({ accountNumber, bankCode, amountVnd, transferContent: reference }) };
  }

  /** `Authorization: Apikey KEY`, compared in constant time (SePay docs, "API Key"). */
  private assertAuthentic(headers: Record<string, string | string[] | undefined>) {
    const given = apiKeyFrom(headers.authorization);
    // Hashing first makes both sides the same length, so the comparison leaks nothing about the key.
    const digest = (value: string) => createHash("sha256").update(value).digest();
    const same = timingSafeEqual(digest(given ?? ""), digest(this.config.apiKey));
    if (given === null || !same) throw new InvalidSignatureError();
  }

  verifyWebhook(headers: Record<string, string | string[] | undefined>, rawBody: string): VerifiedEvent | null {
    this.assertAuthentic(headers);
    const body: unknown = JSON.parse(rawBody);
    const transfer = parseSepayPayload(body);
    if (!transfer) {
      // A test send (id 0) has nothing to keep. A body with an id that we cannot read might be real money: keep it for an admin.
      const id = sepayIdOf(body);
      if (!id) return null;
      new Logger("Payments").error(`SePay transaction ${id} could not be read; kept for an admin.`);
      return { eventId: id, reference: "", references: [], type: "UNREADABLE", amountVnd: 0 };
    }
    // Money going out: acknowledged, nothing to apply.
    if (!transfer.incoming) return null;
    const references = extractTransferCodes(this.config.transferPrefix, transfer.content, transfer.code);
    return { eventId: transfer.id, reference: references[0] ?? "", references, type: "PAID", amountVnd: transfer.amountVnd };
  }

  refund(): Promise<{ refundReference: string }> {
    return Promise.reject(new Error("A bank transfer is refunded by hand; PaymentsService marks the order instead."));
  }
}

/** Reads and checks the SEPAY_* variables; every problem is named, no value is printed. */
export function sepayConfigFromEnv(env: Record<string, string | undefined>): SepayConfig {
  const read = (name: string) => env[name]?.trim() ?? "";
  const problems: string[] = [];
  const apiKey = read("SEPAY_API_KEY");
  const bankCode = read("SEPAY_BANK_CODE");
  const accountNumber = read("SEPAY_BANK_ACCOUNT").replace(/\s+/g, "");
  const accountName = read("SEPAY_ACCOUNT_NAME");
  const transferPrefix = (read("SEPAY_TRANSFER_PREFIX") || "IW").toUpperCase();
  if (apiKey.length < 16) problems.push("SEPAY_API_KEY must be set (at least 16 characters; the key entered for the webhook in SePay)");
  if (!bankCode) problems.push("SEPAY_BANK_CODE must be set (SePay's short bank name, e.g. MBBank)");
  if (!/^[0-9A-Za-z]{4,30}$/.test(accountNumber)) problems.push("SEPAY_BANK_ACCOUNT must be set (the account number, letters and digits only)");
  if (!accountName) problems.push("SEPAY_ACCOUNT_NAME must be set (the account holder's name)");
  if (!/^[A-Z0-9]{2,6}$/.test(transferPrefix)) problems.push("SEPAY_TRANSFER_PREFIX must be 2 to 6 letters or digits");
  if (problems.length) throw new Error(`PAYMENT_PROVIDER=sepay is not configured: ${problems.join("; ")}.`);
  return { apiKey, bankCode, accountNumber, accountName, transferPrefix };
}

/**
 * PAYMENT_PROVIDER=mock|sepay|none (default: mock outside production, none in
 * production). The mock in production is a configuration error that stops
 * the server: it would mark unpaid lessons as paid. sepay moves real money
 * and is allowed anywhere, once its variables are set.
 */
export function createPaymentProvider(env: Record<string, string | undefined>): PaymentProvider {
  const production = env.NODE_ENV === "production";
  const choice = env.PAYMENT_PROVIDER?.trim() || (production ? "none" : "mock");
  if (choice === "mock") {
    if (production) throw new Error("PAYMENT_PROVIDER=mock cannot run in production: it marks lessons as paid without money.");
    return new MockPaymentProvider(env.WEB_APP_ORIGIN || "http://localhost:3000", env.PAYMENT_MOCK_SECRET || undefined);
  }
  if (choice === "sepay") return new SepayPaymentProvider(sepayConfigFromEnv(env));
  if (choice === "none") return new UnavailablePaymentProvider();
  throw new Error(`Unknown PAYMENT_PROVIDER "${choice}". Supported: mock (development only), sepay, none.`);
}
