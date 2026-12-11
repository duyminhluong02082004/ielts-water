/**
 * PAY-01 — money as pure rules: how a price splits between the platform and
 * the tutor, which ledger rows a payment and a refund write, and when a
 * cancellation is refunded. Integer VND throughout; no floating point ever
 * touches an amount that is stored.
 */

export type Split = { amountVnd: number; commissionBps: number; commissionVnd: number; tutorEarningVnd: number };

/** The platform's share is rounded to the nearest đồng; the tutor gets the rest, so the parts always add up. */
export function splitAmount(amountVnd: number, commissionBps: number): Split {
  if (!Number.isInteger(amountVnd) || amountVnd < 0) throw new Error("amountVnd must be a non-negative integer");
  if (!Number.isInteger(commissionBps) || commissionBps < 0 || commissionBps > 10_000) throw new Error("commissionBps must be 0..10000");
  const commissionVnd = Math.round((amountVnd * commissionBps) / 10_000);
  return { amountVnd, commissionBps, commissionVnd, tutorEarningVnd: amountVnd - commissionVnd };
}

export type LedgerRow = {
  account: "LEARNER" | "PLATFORM" | "TUTOR";
  type: "CHARGE" | "COMMISSION" | "TUTOR_EARNING" | "REFUND" | "COMMISSION_REVERSAL" | "EARNING_REVERSAL";
  amountVnd: number;
};

/** A successful payment: the learner pays, the platform and the tutor receive. Sums to zero. */
export function paymentRows(split: Split): LedgerRow[] {
  return [
    { account: "LEARNER", type: "CHARGE", amountVnd: -split.amountVnd },
    { account: "PLATFORM", type: "COMMISSION", amountVnd: split.commissionVnd },
    { account: "TUTOR", type: "TUTOR_EARNING", amountVnd: split.tutorEarningVnd },
  ];
}

/** PREM-01: a Premium purchase has no tutor. The learner pays, the platform keeps it all. Sums to zero. */
export function premiumRows(amountVnd: number): LedgerRow[] {
  return [
    { account: "LEARNER", type: "CHARGE", amountVnd: -amountVnd },
    { account: "PLATFORM", type: "COMMISSION", amountVnd },
  ];
}

/** A full refund: new rows reversing the payment, never an edit. Sums to zero. */
export function refundRows(split: Split): LedgerRow[] {
  return [
    { account: "LEARNER", type: "REFUND", amountVnd: split.amountVnd },
    { account: "PLATFORM", type: "COMMISSION_REVERSAL", amountVnd: -split.commissionVnd },
    { account: "TUTOR", type: "EARNING_REVERSAL", amountVnd: -split.tutorEarningVnd },
  ];
}

export function sumRows(rows: { amountVnd: number }[]): number {
  return rows.reduce((total, row) => total + row.amountVnd, 0);
}

export type CancelledBy = "LEARNER" | "TUTOR" | "ADMIN";

/**
 * The default policy until the product owner sets one (SOC-00 §4): a tutor or
 * an admin cancelling always refunds in full; a learner cancelling refunds in
 * full up to `fullRefundHours` before the start, and not after.
 */
export function refundOnCancel(by: CancelledBy, startsAt: Date, now: Date, fullRefundHours: number): "FULL" | "NONE" {
  if (by !== "LEARNER") return "FULL";
  return startsAt.getTime() - now.getTime() >= fullRefundHours * 3_600_000 ? "FULL" : "NONE";
}

// ---- holding and disputes (PAY-02) -------------------------------------------------

/** A learner may report a problem from the start of the lesson until the hold ends. */
export function canOpenDispute(startsAt: Date, endsAt: Date, now: Date, holdHours: number): boolean {
  return now.getTime() >= startsAt.getTime() && now.getTime() <= endsAt.getTime() + holdHours * 3_600_000;
}

/** The moment a lesson’s earning stops being held, if no dispute is open. */
export function releaseAt(endsAt: Date, holdHours: number): Date {
  return new Date(endsAt.getTime() + holdHours * 3_600_000);
}

// ---- configuration ------------------------------------------------------------

export type PaymentSettings = {
  commissionBps: number;
  fullRefundHours: number;
  holdMinutes: number;
  minLeadMinutes: number;
  bookingDays: number;
  /** PAY-02: hours after a lesson ends during which the tutor’s earning is held and the learner may open a dispute. */
  payoutHoldHours: number;
};

/** From the environment, with the documented defaults. Bad values stop the server rather than charge the wrong amount. */
export function paymentSettings(env: Record<string, string | undefined>): PaymentSettings {
  const read = (name: string, fallback: number, min: number, max: number) => {
    const raw = env[name]?.trim();
    if (!raw) return fallback;
    const value = Number(raw);
    if (!Number.isInteger(value) || value < min || value > max) throw new Error(`${name} must be an integer from ${min} to ${max}`);
    return value;
  };
  return {
    commissionBps: read("COMMISSION_RATE_BPS", 2000, 0, 10_000),
    fullRefundHours: read("REFUND_FULL_HOURS_BEFORE", 24, 0, 24 * 30),
    holdMinutes: read("BOOKING_HOLD_MINUTES", 15, 5, 120),
    minLeadMinutes: read("BOOKING_MIN_LEAD_MINUTES", 120, 0, 24 * 60 * 7),
    bookingDays: read("BOOKING_WINDOW_DAYS", 14, 1, 60),
    payoutHoldHours: read("PAYOUT_HOLD_HOURS", 24, 1, 24 * 14),
  };
}
