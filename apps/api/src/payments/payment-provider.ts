import { createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";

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
 */

export type PaymentEventType = "PAID" | "FAILED";
export type VerifiedEvent = { eventId: string; reference: string; type: PaymentEventType; amountVnd: number };

export interface PaymentProvider {
  readonly name: string;
  readonly isTestMode: boolean;
  readonly available: boolean;
  createCheckout(input: { orderId: string; amountVnd: number; description: string; returnUrl: string }): Promise<{ reference: string; redirectUrl: string }>;
  /** Checks the signature and reads the event; throws on a bad signature. */
  verifyWebhook(headers: Record<string, string | string[] | undefined>, rawBody: string): VerifiedEvent;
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
  private readonly secret: Buffer;

  constructor(
    private readonly webOrigin: string,
    secret?: string,
  ) {
    this.secret = secret ? Buffer.from(secret) : randomBytes(32);
  }

  async createCheckout(input: { orderId: string; amountVnd: number }): Promise<{ reference: string; redirectUrl: string }> {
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

  createCheckout(): Promise<{ reference: string; redirectUrl: string }> {
    return Promise.reject(new PaymentsUnavailableError());
  }

  verifyWebhook(): VerifiedEvent {
    throw new InvalidSignatureError();
  }

  refund(): Promise<{ refundReference: string }> {
    return Promise.reject(new PaymentsUnavailableError());
  }
}

/**
 * PAYMENT_PROVIDER=mock|none (default: mock outside production, none in
 * production). The mock in production is a configuration error that stops
 * the server: it would mark unpaid lessons as paid.
 */
export function createPaymentProvider(env: { NODE_ENV?: string; PAYMENT_PROVIDER?: string; WEB_APP_ORIGIN?: string; PAYMENT_MOCK_SECRET?: string }): PaymentProvider {
  const production = env.NODE_ENV === "production";
  const choice = env.PAYMENT_PROVIDER?.trim() || (production ? "none" : "mock");
  if (choice === "mock") {
    if (production) throw new Error("PAYMENT_PROVIDER=mock cannot run in production: it marks lessons as paid without money.");
    return new MockPaymentProvider(env.WEB_APP_ORIGIN || "http://localhost:3000", env.PAYMENT_MOCK_SECRET || undefined);
  }
  if (choice === "none") return new UnavailablePaymentProvider();
  throw new Error(`Unknown PAYMENT_PROVIDER "${choice}". Supported: mock (development only), none.`);
}
