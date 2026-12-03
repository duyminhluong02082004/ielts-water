import { createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { InvalidSignatureError, type CheckoutResult, type PaymentEventType, type PaymentProvider, type VerifiedEvent } from "../../src/payments/payment-provider";

export const FAKE_SIGNATURE_HEADER = "x-fake-signature";

/**
 * PAY-06 — a payment provider for automated tests only. It never ships with the app
 * (createPaymentProvider does not know it): a test injects it by overriding the
 * PAYMENT_PROVIDER token. Orders it creates are test mode, so the ledger keeps them
 * apart from real money, and it can sign the webhooks it later receives.
 */
export class FakePaymentProvider implements PaymentProvider {
  readonly name = "fake";
  readonly isTestMode = true;
  readonly available = true;
  readonly manualRefund = false;
  private readonly secret: Buffer;

  constructor(secret?: string) {
    this.secret = secret ? Buffer.from(secret) : randomBytes(32);
  }

  async createCheckout(input: { orderId: string; amountVnd: number }): Promise<CheckoutResult> {
    const reference = `fakepay_${randomUUID()}`;
    return { reference, redirectUrl: `https://fake-gateway.test/pay?ref=${encodeURIComponent(reference)}&amount=${input.amountVnd}` };
  }

  sign(rawBody: string): string {
    return createHmac("sha256", this.secret).update(rawBody).digest("hex");
  }

  /** What the fake gateway would POST: a body and its signature. */
  simulate(reference: string, type: PaymentEventType, amountVnd: number): { rawBody: string; signature: string } {
    const rawBody = JSON.stringify({ eventId: `evt_${randomUUID()}`, reference, type, amountVnd });
    return { rawBody, signature: this.sign(rawBody) };
  }

  verifyWebhook(headers: Record<string, string | string[] | undefined>, rawBody: string): VerifiedEvent {
    const given = headers[FAKE_SIGNATURE_HEADER];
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
    return { refundReference: `fakerefund_${randomUUID()}` };
  }
}
